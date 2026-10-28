// Checks the invite rules against the staging Firestore project. There is no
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
import { getFirestore, doc, setDoc, getDoc, collection, getDocs, deleteDoc } from "firebase/firestore";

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
const made = { uids: [], creatorIds: [], invites: [] };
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

// A first application needs a confirmed address. Every account here has one
// unless it says otherwise.
async function makeAccount(label, confirmed = true) {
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

try {
  const plain = await makeAccount("plain");
  const granted = await makeAccount("granted");
  const unconfirmed = await makeAccount("unconfirmed", false);
  await adminDb.collection("applyGrants").doc(unconfirmed.uid).set({
    inviteId: "rules-check", grantedAt: FieldValue.serverTimestamp(),
  });
  await adminDb.collection("applyGrants").doc(granted.uid).set({
    inviteId: "rules-check", grantedAt: FieldValue.serverTimestamp(),
  });
  const inviteId = `rules-check-${Date.now()}`;
  made.invites.push(inviteId);
  await adminDb.collection("invites").doc(inviteId).set({ status: "waiting", email: "x@kelele.test" });

  // Account without a grant.
  await signInWithEmailAndPassword(auth, plain.email, PASSWORD);
  const plainCreator = doc(collection(db, "creators"));
  made.creatorIds.push(plainCreator.id);
  check("no grant: creator create is denied",
    (await attempt(() => setDoc(plainCreator, pendingCreator(plain.uid)))) === "denied");
  check("no grant: cannot write its own applyGrants",
    (await attempt(() => setDoc(doc(db, "applyGrants", plain.uid), { inviteId: "forged" }))) === "denied");
  check("non-admin: cannot read invites",
    (await attempt(() => getDocs(collection(db, "invites")))) === "denied");
  check("non-admin: cannot write invites",
    (await attempt(() => setDoc(doc(db, "invites", "forged"), { status: "waiting" }))) === "denied");
  check("non-admin: cannot read another account's grant",
    (await attempt(() => getDoc(doc(db, "applyGrants", granted.uid)))) === "denied");
  await signOut(auth);

  // Account with a grant, but an address nobody has confirmed. Pass
  // --confirmed once that rule is live.
  if (process.argv.includes("--confirmed")) {
    await signInWithEmailAndPassword(auth, unconfirmed.email, PASSWORD);
    const blocked = doc(collection(db, "creators"));
    made.creatorIds.push(blocked.id);
    check("grant but unconfirmed address: creator create is denied",
      (await attempt(() => setDoc(blocked, pendingCreator(unconfirmed.uid)))) === "denied");
    await signOut(auth);
  } else {
    console.log("SKIP  the unconfirmed address check (pass --confirmed once that rule is live)");
  }

  // Account with a grant.
  await signInWithEmailAndPassword(auth, granted.email, PASSWORD);
  check("grant: can read its own grant",
    (await attempt(() => getDoc(doc(db, "applyGrants", granted.uid)))) === "allowed");
  const grantedCreator = doc(collection(db, "creators"));
  made.creatorIds.push(grantedCreator.id);
  check("grant: creator create is allowed",
    (await attempt(() => setDoc(grantedCreator, pendingCreator(granted.uid)))) === "allowed");
  check("grant: cannot delete its own grant",
    (await attempt(() => deleteDoc(doc(db, "applyGrants", granted.uid)))) === "denied");
  check("grant: owner can still update its own creator record",
    (await attempt(() => setDoc(grantedCreator, { name: "Rules Check Edited" }, { merge: true }))) === "allowed");
  await signOut(auth);
} finally {
  for (const id of made.creatorIds) await adminDb.collection("creators").doc(id).delete().catch(() => {});
  for (const id of made.invites) await adminDb.collection("invites").doc(id).delete().catch(() => {});
  for (const uid of made.uids) {
    await adminDb.collection("applyGrants").doc(uid).delete().catch(() => {});
    await adminDb.collection("users").doc(uid).delete().catch(() => {});
    await adminAuth.deleteUser(uid).catch((e) => console.error(`cleanup: could not delete ${uid}`, e));
  }
  console.log(`Cleaned up ${made.uids.length} accounts, ${made.creatorIds.length} creator docs, ${made.invites.length} invites.`);
}

console.log(failures === 0 ? "All rule checks passed." : `${failures} rule check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
