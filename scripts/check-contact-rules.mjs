// Checks the rules on a creator's contact details
// (creators/{id}/contact/current) against the staging Firestore project.
// There is no emulator in this repo, so the rules are tested where they run.
//
// Needs FIREBASE_SERVICE_ACCOUNT_PATH pointing at the STAGING service
// account, and the staging NEXT_PUBLIC_FIREBASE_* values in the environment
// (node --env-file=.env.local). Creates throwaway accounts and records and
// deletes them in a finally block.
//
// Pass --stage2 once the second half of the rules is live. It adds the
// checks that the creator document itself refuses contact fields.
import { readFileSync } from "node:fs";
import { initializeApp as initAdmin, cert } from "firebase-admin/app";
import { getAuth as getAdminAuth } from "firebase-admin/auth";
import { getFirestore as getAdminDb, FieldValue } from "firebase-admin/firestore";
import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword, signOut } from "firebase/auth";
import {
  getFirestore, doc, setDoc, getDoc, collection, writeBatch, serverTimestamp,
} from "firebase/firestore";

const STAGE2 = process.argv.includes("--stage2");
const PROJECT = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
if (PROJECT !== "kelele-genius-staging") {
  console.error(`Refusing to run: project is ${PROJECT}, not kelele-genius-staging.`);
  process.exit(2);
}
const sa = JSON.parse(readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT_PATH, "utf-8"));
if (sa.project_id !== "kelele-genius-staging") {
  console.error(`Refusing to run: service account is for ${sa.project_id}.`);
  process.exit(2);
}
initAdmin({ credential: cert(sa) });
const adminAuth = getAdminAuth();
const adminDb = getAdminDb();

const client = initializeApp({
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: PROJECT,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
});
const auth = getAuth(client);
const db = getFirestore(client);

const stamp = Date.now();
const PASSWORD = `rules-check-${stamp}-x`;
const made = { uids: [], creatorIds: [] };
let failures = 0;

function check(name, ok, extra = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  (${extra})`}`);
  if (!ok) failures++;
}
async function attempt(fn) {
  try {
    await fn();
    return "allowed";
  } catch (err) {
    return err?.code === "permission-denied" ? "denied" : `error: ${err?.code ?? err}`;
  }
}
async function expectIt(name, want, fn) {
  const got = await attempt(fn);
  check(name, got === want, `wanted ${want}, got ${got}`);
}

// A first application needs a confirmed address, so these accounts have one.
const confirmed = true;

async function makeAccount(label, powers = {}) {
  const email = `rules-check-contact-${label}-${stamp}@kelele.test`;
  const user = await adminAuth.createUser({ email, password: PASSWORD, emailVerified: confirmed });
  made.uids.push(user.uid);
  await adminDb.collection("users").doc(user.uid).set({
    name: label, email, role: "creative", initials: "RC", bookmarks: [], ...powers,
  });
  return { uid: user.uid, email };
}

const CONTACT = {
  email: "rules-check@kelele.test", phone: "+256700000000", whatsapp: "",
  website: "https://example.test", behance: "", instagram: "@rules", youtube: "",
  linkedin: "", portfolioOther: "", externalLinks: [{ label: "Shop", url: "https://shop.test" }],
};

async function makeCreator(ownerUid, { status, isPublic, skill }) {
  const ref = await adminDb.collection("creators").add({
    userId: ownerUid, name: `Rules Check ${stamp}`, status, isPublic, primarySkill: skill,
  });
  made.creatorIds.push(ref.id);
  await ref.collection("contact").doc("current").set(CONTACT);
  return ref.id;
}

const contactOf = (id) => doc(db, "creators", id, "contact", "current");
const write = (extra = {}) => ({ ...CONTACT, phone: "+256711111111", updatedAt: serverTimestamp(), ...extra });

try {
  const owner = await makeAccount("owner");
  const listed = await makeCreator(owner.uid, { status: "verified", isPublic: true, skill: "Photographer" });
  const hidden = await makeCreator(owner.uid, { status: "verified", isPublic: false, skill: "Photographer" });
  const applicant = await makeAccount("applicant");
  const pendingPhoto = await makeCreator(applicant.uid, { status: "pending", isPublic: false, skill: "Photographer" });
  const pendingIllus = await makeCreator(applicant.uid, { status: "pending", isPublic: false, skill: "Illustrator" });
  const member = await makeAccount("member");
  const reviewer = await makeAccount("reviewer", { reviewCategories: ["Photographer"] });
  const admin = await makeAccount("admin", { isAdmin: true });
  const fresh = await makeAccount("fresh");
  await adminDb.collection("applyGrants").doc(fresh.uid).set({
    inviteId: "rules-check", grantedAt: FieldValue.serverTimestamp(),
  });

  // ── A visitor with no account ────────────────────────────────────
  await signOut(auth).catch(() => {});
  await expectIt("no account: refused the details of a listed profile", "denied",
    () => getDoc(contactOf(listed)));
  await expectIt("no account: refused the details of a pending application", "denied",
    () => getDoc(contactOf(pendingPhoto)));
  await expectIt("no account: still reads the listed profile itself", "allowed",
    () => getDoc(doc(db, "creators", listed)));

  // ── A signed-in member ───────────────────────────────────────────
  await signInWithEmailAndPassword(auth, member.email, PASSWORD);
  let seen = null;
  await expectIt("member: reads the details of a listed profile", "allowed", async () => {
    seen = (await getDoc(contactOf(listed))).data();
  });
  check("member: the details are the stored ones", seen?.email === CONTACT.email && seen?.phone === CONTACT.phone);
  await expectIt("member: refused the details of a pending application", "denied",
    () => getDoc(contactOf(pendingPhoto)));
  await expectIt("member: refused the details of a verified profile that is not public", "denied",
    () => getDoc(contactOf(hidden)));
  await expectIt("member: cannot change someone else's details", "denied",
    () => setDoc(contactOf(listed), write()));
  await signOut(auth);

  // ── The owner ────────────────────────────────────────────────────
  await signInWithEmailAndPassword(auth, applicant.email, PASSWORD);
  await expectIt("owner: reads their own details while still pending", "allowed",
    () => getDoc(contactOf(pendingPhoto)));
  await expectIt("owner: saves their own details", "allowed",
    () => setDoc(contactOf(pendingPhoto), write()));
  await expectIt("owner: cannot add a field that is not a contact detail", "denied",
    () => setDoc(contactOf(pendingPhoto), write({ isAdmin: true })));
  await expectIt("owner: cannot save a detail that is not text", "denied",
    () => setDoc(contactOf(pendingPhoto), write({ phone: 12345 })));
  await expectIt("owner: cannot write under another name than current", "denied",
    () => setDoc(doc(db, "creators", pendingPhoto, "contact", "other"), write()));
  await signOut(auth);

  // ── A new application, saved in one batch ────────────────────────
  await signInWithEmailAndPassword(auth, fresh.email, PASSWORD);
  const newCreator = doc(collection(db, "creators"));
  made.creatorIds.push(newCreator.id);
  await expectIt("new applicant: creator record and details save together", "allowed", async () => {
    const batch = writeBatch(db);
    batch.set(newCreator, {
      userId: fresh.uid, name: "Fresh", status: "pending", isPublic: false,
      primarySkill: "Photographer", mainSkill: { discipline: "Photographer" },
    });
    batch.set(contactOf(newCreator.id), write());
    await batch.commit();
  });
  await expectIt("new applicant: reads back the details they saved", "allowed",
    () => getDoc(contactOf(newCreator.id)));
  await signOut(auth);

  // ── A reviewer ───────────────────────────────────────────────────
  await signInWithEmailAndPassword(auth, reviewer.email, PASSWORD);
  await expectIt("reviewer: reads the details of an application in their category", "allowed",
    () => getDoc(contactOf(pendingPhoto)));
  await expectIt("reviewer: refused the details of an application in another category", "denied",
    () => getDoc(contactOf(pendingIllus)));
  await expectIt("reviewer: cannot change an applicant's details", "denied",
    () => setDoc(contactOf(pendingPhoto), write()));
  await signOut(auth);

  // ── An admin ─────────────────────────────────────────────────────
  await signInWithEmailAndPassword(auth, admin.email, PASSWORD);
  await expectIt("admin: reads the details of any application", "allowed",
    () => getDoc(contactOf(pendingIllus)));
  await expectIt("admin: can correct someone's details", "allowed",
    () => setDoc(contactOf(pendingIllus), write()));
  await signOut(auth);

  // ── The creator document refuses contact fields (second half) ────
  if (STAGE2) {
    await signInWithEmailAndPassword(auth, applicant.email, PASSWORD);
    await expectIt("stage 2: owner cannot put an email on the creator record", "denied",
      () => setDoc(doc(db, "creators", pendingPhoto), { email: "leak@kelele.test" }, { merge: true }));
    await expectIt("stage 2: owner cannot put a link on the creator record", "denied",
      () => setDoc(doc(db, "creators", pendingPhoto), { website: "https://leak.test" }, { merge: true }));
    await expectIt("stage 2: an ordinary edit of the creator record still saves", "allowed",
      () => setDoc(doc(db, "creators", pendingPhoto), { bio: "Edited" }, { merge: true }));
    await signOut(auth);
    await signInWithEmailAndPassword(auth, fresh.email, PASSWORD);
    const leaky = doc(collection(db, "creators"));
    made.creatorIds.push(leaky.id);
    await expectIt("stage 2: a new creator record cannot carry a phone number", "denied",
      () => setDoc(leaky, { userId: fresh.uid, name: "Fresh", status: "pending", isPublic: false, phone: "+256700000001" }));
    await signOut(auth);
  } else {
    console.log("SKIP  stage 2 checks (pass --stage2 once the second half of the rules is live)");
  }
} finally {
  for (const id of made.creatorIds) {
    await adminDb.recursiveDelete(adminDb.collection("creators").doc(id)).catch(() => {});
  }
  for (const uid of made.uids) {
    await adminDb.collection("applyGrants").doc(uid).delete().catch(() => {});
    await adminDb.collection("users").doc(uid).delete().catch(() => {});
    await adminAuth.deleteUser(uid).catch((e) => console.error(`cleanup: could not delete ${uid}`, e));
  }
  console.log(`Cleaned up ${made.uids.length} accounts and ${made.creatorIds.length} creator records.`);
}

console.log(failures === 0 ? "All contact rule checks passed." : `${failures} contact rule check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
