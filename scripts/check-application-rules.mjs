// Checks the rules on the private application answers
// (creators/{id}/application/current) against the staging Firestore project. There is no
// emulator in this repo, so the rules are tested where they run.
//
// Needs FIREBASE_SERVICE_ACCOUNT_PATH pointing at the STAGING service account,
// and the staging NEXT_PUBLIC_FIREBASE_* values in the environment (source
// .env.local). Creates two throwaway accounts and deletes them, with every
// document they made, in a finally block.
import { readFileSync } from "node:fs";
import { initializeApp as initAdmin, cert } from "firebase-admin/app";
import { getAuth as getAdminAuth } from "firebase-admin/auth";
import { getFirestore as getAdminDb, FieldValue } from "firebase-admin/firestore";
import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { getFirestore, doc, setDoc, getDoc, writeBatch, serverTimestamp, Timestamp } from "firebase/firestore";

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

const PASSWORD = `rules-check-${Date.now()}-x`;
const made = { uids: [], creatorIds: [] };
let failures = 0;

function check(name, ok) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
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

// A first application needs a confirmed address, so these accounts have one.
const confirmed = true;

async function makeAccount(label) {
  const email = `rules-check-${label}-${Date.now()}@kelele.test`;
  const user = await adminAuth.createUser({ email, password: PASSWORD, emailVerified: confirmed });
  made.uids.push(user.uid);
  await adminDb.collection("users").doc(user.uid).set({
    name: label, email, role: "finder", initials: "RC", bookmarks: [],
  });
  return { uid: user.uid, email };
}

function pendingCreator(uid) {
  return { userId: uid, name: "Rules Check", status: "pending", isPublic: false };
}

const answers = (extra = {}) => ({
  references: "Ref", comments: "", certificates: "", heardAbout: "A friend",
  aiImageUrls: [], termsAcceptedAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra,
});

try {
  const owner = await makeAccount("owner");
  const other = await makeAccount("other");
  const admin = await makeAccount("admin");
  await adminDb.collection("users").doc(admin.uid).update({ role: "admin" });
  await adminDb.collection("applyGrants").doc(owner.uid).set({
    inviteId: "rules-check", grantedAt: FieldValue.serverTimestamp(),
  });

  await signInWithEmailAndPassword(auth, owner.email, PASSWORD);
  const creatorRef = doc(db, "creators", `rules-check-${Date.now()}`);
  made.creatorIds.push(creatorRef.id);
  const appRef = doc(db, "creators", creatorRef.id, "application", "current");
  check("owner: can save the application with a new creator in one batch",
    (await attempt(async () => {
      const b = writeBatch(db);
      b.set(creatorRef, pendingCreator(owner.uid));
      b.set(appRef, answers());
      await b.commit();
    })) === "allowed");
  check("owner: can read its own answers", (await attempt(() => getDoc(appRef))) === "allowed");
  check("owner: can update its own answers", (await attempt(() => setDoc(appRef, answers({ comments: "later" })))) === "allowed");
  check("owner: cannot add an unknown field", (await attempt(() => setDoc(appRef, answers({ role: "admin" })))) === "denied");
  check("owner: cannot set its own terms time",
    (await attempt(() => setDoc(appRef, answers({ termsAcceptedAt: Timestamp.fromMillis(0) })))) === "denied");
  check("owner: cannot write an answer over 1000 characters",
    (await attempt(() => setDoc(appRef, answers({ references: "x".repeat(1001) })))) === "denied");
  check("owner: cannot write a second document beside current",
    (await attempt(() => setDoc(doc(db, "creators", creatorRef.id, "application", "other"), answers()))) === "denied");
  await signOut(auth);

  await signInWithEmailAndPassword(auth, other.email, PASSWORD);
  check("another account: cannot read the answers", (await attempt(() => getDoc(appRef))) === "denied");
  check("another account: cannot overwrite the answers", (await attempt(() => setDoc(appRef, answers()))) === "denied");
  await signOut(auth);

  check("signed out: cannot read the answers", (await attempt(() => getDoc(appRef))) === "denied");

  await signInWithEmailAndPassword(auth, admin.email, PASSWORD);
  check("admin: can read the answers", (await attempt(() => getDoc(appRef))) === "allowed");
  await signOut(auth);
} finally {
  for (const id of made.creatorIds) {
    await adminDb.recursiveDelete(adminDb.collection("creators").doc(id)).catch((e) => console.error("cleanup", e));
  }
  for (const uid of made.uids) {
    await adminDb.collection("applyGrants").doc(uid).delete().catch(() => {});
    await adminDb.collection("users").doc(uid).delete().catch(() => {});
    await adminAuth.deleteUser(uid).catch((e) => console.error(`cleanup: could not delete ${uid}`, e));
  }
  console.log(`Cleaned up ${made.creatorIds.length} creator(s) and ${made.uids.length} account(s).`);
}

console.log(failures ? `${failures} check(s) failed.` : "All application rule checks passed.");
process.exit(failures ? 1 : 0);
