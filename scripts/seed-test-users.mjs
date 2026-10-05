// Idempotent: provisions test-finder@kelele.test and test-creative@kelele.test
// in Firebase Auth + Firestore for capture script use. Reuses tobi@kelele.com
// for admin where that account exists (production); on kelele-genius-staging
// specifically (an allow-list, not a fallback for "any other project") it
// provisions a throwaway test-admin@kelele.test instead, so admin-gated
// screens stay checkable there too. Writes scripts/.test-users.json with
// UIDs.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadServiceAccount() {
  const path = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  if (!path) throw new Error("FIREBASE_SERVICE_ACCOUNT_PATH not set");
  return JSON.parse(readFileSync(path, "utf-8"));
}

const serviceAccount = loadServiceAccount();
if (!getApps().length) {
  initializeApp({ credential: cert(serviceAccount) });
}
const auth = getAuth();
const db = getFirestore();

// Contact details live in creators/{id}/contact/current, for members only,
// never on the creator document. Must agree with CONTACT_FIELDS in
// src/types/creator-contact.ts.
const CONTACT_FIELDS = [
  "email", "phone", "whatsapp", "website", "behance", "instagram",
  "youtube", "linkedin", "portfolioOther", "externalLinks",
];
function splitContact(data) {
  const creator = { ...data };
  const contact = {};
  for (const f of CONTACT_FIELDS) {
    contact[f] = creator[f] ?? (f === "externalLinks" ? [] : "");
    delete creator[f];
  }
  return { creator, contact };
}

async function ensureUser({ email, password, displayName, role }) {
  let userRecord;
  try {
    userRecord = await auth.getUserByEmail(email);
    console.log(`  ✓ exists: ${email} (${userRecord.uid})`);
  } catch (err) {
    if (err.code === "auth/user-not-found") {
      userRecord = await auth.createUser({
        email,
        password,
        displayName,
        emailVerified: true,
      });
      console.log(`  + created: ${email} (${userRecord.uid})`);
    } else {
      throw err;
    }
  }

  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join("");

  // "admin" is a power now, not an account type: the account stays a finder
  // or a creative and carries isAdmin beside it.
  const isAdmin = role === "admin";
  await db.doc(`users/${userRecord.uid}`).set(
    {
      name: displayName,
      email,
      role: isAdmin ? "finder" : role,
      isAdmin,
      initials,
      bookmarks: [],
      createdAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  return userRecord.uid;
}

async function ensureCreativeProfile(uid, displayName, email) {
  const ref = db.collection("creators").doc(uid);
  const snap = await ref.get();
  if (snap.exists) {
    console.log(`  ✓ creators/${uid} exists`);
    return;
  }

  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join("");

  const mainSkill = {
    discipline: "Graphic Designer",
    specification: "Brand Identity",
    yearsOfExperience: 4,
  };

  const { creator, contact } = splitContact({
    userId: uid,
    name: displayName,
    initials,
    companyName: "Test Studio",
    profilePhotoUrl: "",
    artistName: null,
    companyRole: "founder",
    mainSkill,
    sideSkills: [],
    specialties: ["advertising"],
    software: ["Figma", "Adobe Illustrator"],
    services: "Brand identity & visual systems for test purposes.",
    externalLinks: [],
    featuredVideoUrls: [],
    clients: [],
    primarySkill: mainSkill.discipline,
    skills: [mainSkill.discipline],
    level: 2,
    priceRange: "mid",
    bio: "Capture-script test creative profile. Safe to ignore.",
    location: "Kampala",
    featured: false,
    isPublic: true,
    email,
    phone: "",
    whatsapp: "",
    status: "verified",
    portfolio: [],
    behance: "",
    instagram: "",
    youtube: "",
    linkedin: "",
    website: "",
    portfolioOther: "",
    createdAt: FieldValue.serverTimestamp(),
  });
  await ref.set(creator);
  await ref.collection("contact").doc("current").set(contact);
  console.log(`  + created: creators/${uid}`);
}

async function main() {
  console.log("Provisioning test users…");

  const finderUid = await ensureUser({
    email: "test-finder@kelele.test",
    password: "kelele-test-finder-2026",
    displayName: "Test Finder",
    role: "finder",
  });

  const creativeUid = await ensureUser({
    email: "test-creative@kelele.test",
    password: "kelele-test-creative-2026",
    displayName: "Test Creative",
    role: "creative",
  });
  await ensureCreativeProfile(
    creativeUid,
    "Test Creative",
    "test-creative@kelele.test",
  );

  let adminUid = null;
  let adminEmail = null;
  try {
    const admin = await auth.getUserByEmail("tobi@kelele.com");
    adminUid = admin.uid;
    adminEmail = "tobi@kelele.com";
    console.log(`  ✓ admin: tobi@kelele.com (${adminUid})`);
  } catch {
    // Allow-list, not a deny-list: creating an admin-role account is the
    // single most privileged thing this script does, so it must name the
    // one project where that is acceptable rather than merely exclude the
    // one project where it is not. Any project other than staging skips,
    // including one this script is ever pointed at by mistake.
    if (serviceAccount.project_id === "kelele-genius-staging") {
      adminEmail = "test-admin@kelele.test";
      adminUid = await ensureUser({
        email: adminEmail,
        password: "kelele-test-admin-2026",
        displayName: "Test Admin",
        role: "admin",
      });
      console.log(`  + provisioned admin: ${adminEmail} (${adminUid})`);
    } else {
      console.log(
        `  ! admin tobi@kelele.com not found - ${serviceAccount.project_id} is not the allow-listed staging project`,
      );
    }
  }

  const out = {
    finder: { uid: finderUid, email: "test-finder@kelele.test" },
    creative: { uid: creativeUid, email: "test-creative@kelele.test" },
    admin: adminUid ? { uid: adminUid, email: adminEmail } : null,
  };

  const outPath = join(__dirname, ".test-users.json");
  writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log(`\nWrote ${outPath}`);
}

await main();
