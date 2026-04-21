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

const adminApp: App = getApps().length
  ? getApps()[0]!
  : initializeApp({ credential: cert(loadServiceAccount()) });

export const adminAuth: Auth = getAuth(adminApp);
export const adminDb: Firestore = getFirestore(adminApp);
