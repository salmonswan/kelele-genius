import { readFileSync } from "node:fs";
import { getApps, initializeApp, cert, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

function loadServiceAccount() {
  const path = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  if (!path) {
    throw new Error(
      "FIREBASE_SERVICE_ACCOUNT_PATH env var is not set. " +
        "Point it at the Firebase service account JSON file.",
    );
  }
  const raw = readFileSync(path, "utf-8");
  return JSON.parse(raw);
}

let cached: { app: App; auth: Auth; db: Firestore } | null = null;

function getAdmin() {
  if (cached) return cached;
  const app: App = getApps().length
    ? getApps()[0]!
    : initializeApp({ credential: cert(loadServiceAccount()) });
  cached = { app, auth: getAuth(app), db: getFirestore(app) };
  return cached;
}

export const adminAuth: Auth = new Proxy({} as Auth, {
  get: (_t, prop) => Reflect.get(getAdmin().auth, prop),
});

export const adminDb: Firestore = new Proxy({} as Firestore, {
  get: (_t, prop) => Reflect.get(getAdmin().db, prop),
});
