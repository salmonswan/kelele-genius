// Checks the Terms and Privacy stamp on users/{uid} against the staging
// Firestore project: an account without it, or with a backdated one, is
// refused; a normal sign-up is allowed and saves it; the owner cannot change
// or remove it but can still save bookmarks. Refuses any other project.
// Throwaway accounts are deleted in a finally block.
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
const made = { uids: [] };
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


// Each case gets a fresh Auth account with no users/{uid} document yet, so
// the create rule is what answers.
async function freshAccount(tag) {
  const email = `rules-terms-${tag}-${Date.now()}@kelele.test`;
  const u = await adminAuth.createUser({ email, password: PASSWORD, emailVerified: true });
  made.uids.push(u.uid);
  await signInWithEmailAndPassword(auth, email, PASSWORD);
  return { uid: u.uid, email };
}
const base = (email) => ({ name: "Rules Terms", email, role: "finder", initials: "RT", bookmarks: [] });

try {
  let a = await freshAccount("none");
  check("an account without the terms stamp is refused",
    (await attempt(() => setDoc(doc(db, "users", a.uid), base(a.email)))) === "denied");

  a = await freshAccount("backdated");
  check("a backdated terms stamp is refused",
    (await attempt(() => setDoc(doc(db, "users", a.uid), { ...base(a.email), termsAcceptedAt: Timestamp.fromMillis(Date.now() - 86400000) }))) === "denied");

  a = await freshAccount("ok");
  check("an account with the server's stamp is allowed (normal sign-up)",
    (await attempt(() => setDoc(doc(db, "users", a.uid), { ...base(a.email), createdAt: serverTimestamp(), termsAcceptedAt: serverTimestamp() }))) === "allowed");
  const stored = (await adminDb.collection("users").doc(a.uid).get()).data();
  check("the stamp is saved on the account", !!stored?.termsAcceptedAt?.toDate);

  check("the owner can still save a bookmark (normal use)",
    (await attempt(() => setDoc(doc(db, "users", a.uid), { bookmarks: ["x"] }, { merge: true }))) === "allowed");
  check("the owner cannot change their own stamp",
    (await attempt(() => setDoc(doc(db, "users", a.uid), { termsAcceptedAt: Timestamp.fromMillis(0) }, { merge: true }))) === "denied");
  // A whole-document write that leaves the stamp out removes it.
  const removed = await attempt(() => setDoc(doc(db, "users", a.uid), base(a.email)));
  check(`the owner cannot remove their own stamp (${removed})`, removed === "denied");
  await signOut(auth);
} catch (e) {
  check(`ran: ${e.message}`, false);
} finally {
  for (const uid of made.uids) {
    await adminDb.collection("users").doc(uid).delete().catch((e) => console.error("cleanup", e));
    await adminAuth.deleteUser(uid).catch((e) => console.error("cleanup", e));
  }
  console.log(failures ? `${failures} FAILED` : "all passed");
  process.exit(failures ? 1 : 0);
}
