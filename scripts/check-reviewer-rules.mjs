// Checks the reviewer-by-category rules against the staging Firestore
// project. There is no emulator in this repo, so the rules are tested where
// they run.
//
// Needs FIREBASE_SERVICE_ACCOUNT_PATH pointing at the STAGING service
// account, and the staging NEXT_PUBLIC_FIREBASE_* values in the environment
// (node --env-file=.env.local). Creates throwaway accounts and records and
// deletes them in a finally block.
import { readFileSync } from "node:fs";
import { initializeApp as initAdmin, cert } from "firebase-admin/app";
import { getAuth as getAdminAuth } from "firebase-admin/auth";
import { getFirestore as getAdminDb } from "firebase-admin/firestore";
import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword, signOut } from "firebase/auth";
import {
  getFirestore, doc, setDoc, getDoc, collection, getDocs, query, where,
} from "firebase/firestore";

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

// withRecord false leaves the users document out, for the create checks.
const confirmed = true;

async function makeAccount(label, powers = {}, withRecord = true) {
  const email = `rules-check-${label}-${stamp}@kelele.test`;
  const user = await adminAuth.createUser({ email, password: PASSWORD, emailVerified: confirmed });
  made.uids.push(user.uid);
  if (withRecord) {
    await adminDb.collection("users").doc(user.uid).set({
      name: label, email, role: "creative", initials: "RC", bookmarks: [], ...powers,
    });
  }
  return { uid: user.uid, email };
}

async function makeCreator(ownerUid, primarySkill) {
  const data = {
    userId: ownerUid, name: `Rules Check ${stamp}`, status: "pending", isPublic: false,
  };
  if (primarySkill) data.primarySkill = primarySkill;
  const ref = await adminDb.collection("creators").add(data);
  made.creatorIds.push(ref.id);
  return ref.id;
}

// Gives a record both fields, the way the app saves them.
async function setOwnSkills(id, skill) {
  await adminDb.collection("creators").doc(id).update({ primarySkill: skill, mainSkill: { discipline: skill } });
}

const creators = collection(db, "creators");
const bySkill = (...skills) => query(creators, where("primarySkill", "in", skills));

try {
  const applicant = await makeAccount("applicant");
  const photo = await makeCreator(applicant.uid, "Photographer");
  const illus = await makeCreator(applicant.uid, "Illustrator");
  const noSkill = await makeCreator(applicant.uid, null);

  const reviewer = await makeAccount("reviewer", { reviewCategories: ["Photographer"] });
  const ownPhoto = await makeCreator(reviewer.uid, "Photographer");
  const bareReviewer = await makeAccount("bare-reviewer", { reviewCategories: ["Photographer"] });
  const ownBare = await makeCreator(bareReviewer.uid, null);
  const twoCats = await makeAccount("two-categories", { reviewCategories: ["Photographer", "Illustrator"] });
  const emptyList = await makeAccount("empty", { reviewCategories: [] });
  const oldSwitch = await makeAccount("old-switch", { isReviewer: true });
  const admin = await makeAccount("admin", { isAdmin: true });
  const fresh = await makeAccount("fresh", {}, false);
  const fresh2 = await makeAccount("fresh2", {}, false);

  // ── A Photographer reviewer ───────────────────────────────────────
  await signInWithEmailAndPassword(auth, reviewer.email, PASSWORD);
  await expectIt("reviewer reads an application in their category", "allowed",
    () => getDoc(doc(db, "creators", photo)));
  await expectIt("reviewer reads its private answers", "allowed",
    () => getDoc(doc(db, "creators", photo, "application", "current")));
  await expectIt("reviewer reads its review note", "allowed",
    () => getDoc(doc(db, "creators", photo, "review", "current")));
  await expectIt("reviewer writes their own score sheet on it", "allowed",
    () => setDoc(doc(db, "creators", photo, "scores", reviewer.uid), { ready: false }));

  await expectIt("reviewer is refused an application in another category", "denied",
    () => getDoc(doc(db, "creators", illus)));
  await expectIt("reviewer is refused its private answers", "denied",
    () => getDoc(doc(db, "creators", illus, "application", "current")));
  await expectIt("reviewer is refused its review note", "denied",
    () => getDoc(doc(db, "creators", illus, "review", "current")));
  await expectIt("reviewer is refused a score sheet on it", "denied",
    () => setDoc(doc(db, "creators", illus, "scores", reviewer.uid), { ready: false }));
  await expectIt("reviewer is refused an application with no main skill", "denied",
    () => getDoc(doc(db, "creators", noSkill)));
  await expectIt("reviewer is refused its private answers too", "denied",
    () => getDoc(doc(db, "creators", noSkill, "application", "current")));
  await expectIt("reviewer is refused its review note too", "denied",
    () => getDoc(doc(db, "creators", noSkill, "review", "current")));
  await expectIt("reviewer is refused a score sheet on it too", "denied",
    () => setDoc(doc(db, "creators", noSkill, "scores", reviewer.uid), { ready: false }));
  await expectIt("reviewer can still run the public directory query", "allowed",
    () => getDocs(query(creators, where("isPublic", "==", true), where("status", "in", ["verified", "verifiedEmerging"]))));

  let listed = [];
  await expectIt("reviewer lists their category", "allowed", async () => {
    listed = (await getDocs(bySkill("Photographer"))).docs.map((d) => d.id);
  });
  check("the list holds the Photographer application", listed.includes(photo));
  check("the list holds nothing from another category", !listed.includes(illus));
  await expectIt("reviewer is refused the whole list", "denied", () => getDocs(creators));
  await expectIt("reviewer is refused a list wider than their categories", "denied",
    () => getDocs(bySkill("Photographer", "Illustrator")));
  await expectIt("reviewer is refused a list of another category", "denied",
    () => getDocs(bySkill("Illustrator")));

  await expectIt("reviewer cannot score their own application", "denied",
    () => setDoc(doc(db, "creators", ownPhoto, "scores", reviewer.uid), { ready: false }));
  await expectIt("reviewer still reads their own record", "allowed",
    () => getDoc(doc(db, "creators", ownPhoto)));
  await expectIt("owner query still works for a reviewer", "allowed",
    () => getDocs(query(creators, where("userId", "==", reviewer.uid))));

  // The category and the main skill shown must agree on the reviewer's own
  // record, so an application cannot be filed under one and read as another.
  await setOwnSkills(ownPhoto, "Photographer");
  await expectIt("owner cannot file under a category that differs from the main skill", "denied",
    () => setDoc(doc(db, "creators", ownPhoto), { primarySkill: "Illustrator" }, { merge: true }));
  await expectIt("owner can change category and main skill together", "allowed",
    () => setDoc(doc(db, "creators", ownPhoto),
      { primarySkill: "Illustrator", mainSkill: { discipline: "Illustrator" } }, { merge: true }));
  await expectIt("owner can still make an edit that touches neither", "allowed",
    () => setDoc(doc(db, "creators", ownPhoto), { bio: "Edited" }, { merge: true }));
  await expectIt("reviewer cannot widen their own list", "denied",
    () => setDoc(doc(db, "users", reviewer.uid),
      { reviewCategories: ["Photographer", "Illustrator"] }, { merge: true }));
  await expectIt("reviewer can still edit their own name", "allowed",
    () => setDoc(doc(db, "users", reviewer.uid), { name: "Renamed" }, { merge: true }));
  await signOut(auth);

  // ── A reviewer with two categories ───────────────────────────────
  await signInWithEmailAndPassword(auth, twoCats.email, PASSWORD);
  let both = [];
  await expectIt("a reviewer with two categories lists both in one query", "allowed", async () => {
    both = (await getDocs(bySkill("Photographer", "Illustrator"))).docs.map((d) => d.id);
  });
  check("that list holds an application from each category", both.includes(photo) && both.includes(illus));
  await expectIt("they can also list one category alone", "allowed", () => getDocs(bySkill("Illustrator")));
  await expectIt("they are still refused a third category", "denied",
    () => getDocs(bySkill("Photographer", "Illustrator", "Writer")));
  await expectIt("they read an application in their second category", "allowed",
    () => getDoc(doc(db, "creators", illus)));
  await expectIt("they write their own score sheet in it", "allowed",
    () => setDoc(doc(db, "creators", illus, "scores", twoCats.uid), { ready: false }));
  await expectIt("they read their own score sheet back", "allowed",
    () => getDoc(doc(db, "creators", illus, "scores", twoCats.uid)));
  await expectIt("they cannot read another reviewer's score sheet", "denied",
    () => getDoc(doc(db, "creators", photo, "scores", reviewer.uid)));
  await signOut(auth);

  // ── A reviewer whose own record has no main skill ─────────────────
  await signInWithEmailAndPassword(auth, bareReviewer.email, PASSWORD);
  await expectIt("owner query works when the reviewer's own record has no main skill", "allowed",
    () => getDocs(query(creators, where("userId", "==", bareReviewer.uid))));
  await expectIt("that reviewer reads their own record by id", "allowed",
    () => getDoc(doc(db, "creators", ownBare)));
  await signOut(auth);

  // ── An empty list ────────────────────────────────────────────────
  await signInWithEmailAndPassword(auth, emptyList.email, PASSWORD);
  await expectIt("an empty list opens nothing", "denied",
    () => getDoc(doc(db, "creators", photo)));
  await expectIt("an empty list lists nothing", "denied", () => getDocs(bySkill("Photographer")));
  await expectIt("an account cannot give itself a list", "denied",
    () => setDoc(doc(db, "users", emptyList.uid), { reviewCategories: ["Photographer"] }, { merge: true }));
  await signOut(auth);

  // ── The old switch ───────────────────────────────────────────────
  await signInWithEmailAndPassword(auth, oldSwitch.email, PASSWORD);
  await expectIt("the old reviewer switch alone opens nothing", "denied",
    () => getDoc(doc(db, "creators", photo)));
  await signOut(auth);

  // ── A new account ────────────────────────────────────────────────
  await signInWithEmailAndPassword(auth, fresh.email, PASSWORD);
  await expectIt("a new record cannot carry a list", "denied",
    () => setDoc(doc(db, "users", fresh.uid), {
      name: "Fresh", email: fresh.email, role: "finder", initials: "F", bookmarks: [],
      reviewCategories: ["Photographer"],
    }));
  await signOut(auth);
  await signInWithEmailAndPassword(auth, fresh2.email, PASSWORD);
  await expectIt("a new record without powers is accepted", "allowed",
    () => setDoc(doc(db, "users", fresh2.uid), {
      name: "Fresh", email: fresh2.email, role: "finder", initials: "F", bookmarks: [],
    }));
  await signOut(auth);

  // ── An admin ─────────────────────────────────────────────────────
  await signInWithEmailAndPassword(auth, admin.email, PASSWORD);
  await expectIt("admin reads any category", "allowed", () => getDoc(doc(db, "creators", illus)));
  await expectIt("admin reads a record with no main skill", "allowed",
    () => getDoc(doc(db, "creators", noSkill)));
  await expectIt("admin lists everything", "allowed", () => getDocs(creators));
  await signOut(auth);
} finally {
  for (const id of made.creatorIds) {
    await adminDb.recursiveDelete(adminDb.collection("creators").doc(id)).catch(() => {});
  }
  for (const uid of made.uids) {
    await adminDb.collection("users").doc(uid).delete().catch(() => {});
    await adminAuth.deleteUser(uid).catch((e) => console.error(`cleanup: could not delete ${uid}`, e));
  }
  console.log(`Cleaned up ${made.uids.length} accounts and ${made.creatorIds.length} creator records.`);
}

console.log(failures === 0 ? "All reviewer rule checks passed." : `${failures} reviewer rule check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
