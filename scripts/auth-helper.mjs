// Helpers for getting Firebase auth state into a Playwright page.
// - mintAuthForUid(uid): admin SDK custom token → REST exchange → idToken/refreshToken
// - injectFirebaseAuth(page, payload): writes IndexedDB so Flutter web SDK wakes up authed
// - setNextSession(page, idToken, base): POSTs to /api/auth/session for cookie-based auth

import { readFileSync } from "node:fs";
import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

function loadServiceAccount() {
  const path = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  if (!path) throw new Error("FIREBASE_SERVICE_ACCOUNT_PATH not set");
  return JSON.parse(readFileSync(path, "utf-8"));
}

if (!getApps().length) {
  initializeApp({ credential: cert(loadServiceAccount()) });
}
const adminAuth = getAuth();

export const FIREBASE_API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
if (!FIREBASE_API_KEY) {
  throw new Error("NEXT_PUBLIC_FIREBASE_API_KEY not set");
}

// Mint custom token (admin SDK) → exchange for idToken (REST).
// Returns { idToken, refreshToken, localId, expiresIn }
export async function mintAuthForUid(uid) {
  const customToken = await adminAuth.createCustomToken(uid);
  const url = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${FIREBASE_API_KEY}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: customToken, returnSecureToken: true }),
  });
  if (!res.ok) {
    throw new Error(`signInWithCustomToken failed: ${res.status} ${await res.text()}`);
  }
  const data = await res.json();
  return {
    idToken: data.idToken,
    refreshToken: data.refreshToken,
    localId: data.localId,
    expiresIn: parseInt(data.expiresIn, 10),
  };
}

// Resolves the user record so we can fill displayName/email in the Web SDK
// persistence payload — mismatched values won't break auth but show wrong UI.
export async function getUserRecord(uid) {
  return adminAuth.getUser(uid);
}

// POST idToken to /api/auth/session — sets the HttpOnly cookie that Next gates
// authed pages on. Run this from the page context so the browser stores the
// Set-Cookie response.
export async function setNextSession(page, idToken, base) {
  const result = await page.evaluate(
    async ({ url, idToken }) => {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        credentials: "include",
      });
      const text = await res.text();
      return { ok: res.ok, status: res.status, body: text };
    },
    { url: `${base}/api/auth/session`, idToken },
  );
  if (!result.ok) {
    throw new Error(`setNextSession failed: ${result.status} ${result.body}`);
  }
}

// Inject Firebase Web SDK auth state into IndexedDB. Both Flutter web and
// Next.js use the JS SDK with the same project, so the same payload works
// for both. Schema:
// https://github.com/firebase/firebase-js-sdk/blob/master/packages/auth/src/core/persistence/indexed_db.ts
// DB: firebaseLocalStorageDb, store: firebaseLocalStorage, key field: fbase_key
export async function injectFirebaseAuth(page, payload) {
  // payload = { uid, email, displayName, idToken, refreshToken, expiresIn, apiKey }
  const expirationTime = Date.now() + payload.expiresIn * 1000;
  const now = Date.now().toString();

  const userValue = {
    uid: payload.uid,
    email: payload.email,
    emailVerified: true,
    isAnonymous: false,
    providerData: [
      {
        providerId: "password",
        uid: payload.email,
        displayName: payload.displayName ?? null,
        email: payload.email,
        phoneNumber: null,
        photoURL: null,
      },
    ],
    stsTokenManager: {
      refreshToken: payload.refreshToken,
      accessToken: payload.idToken,
      expirationTime,
    },
    createdAt: now,
    lastLoginAt: now,
    apiKey: payload.apiKey,
    appName: "[DEFAULT]",
    displayName: payload.displayName ?? null,
  };

  const fbaseKey = `firebase:authUser:${payload.apiKey}:[DEFAULT]`;

  await page.evaluate(
    async ({ fbaseKey, userValue }) => {
      // Open or create the DB. The Web SDK uses version 1.
      await new Promise((resolve, reject) => {
        const req = indexedDB.open("firebaseLocalStorageDb", 1);
        req.onupgradeneeded = () => {
          req.result.createObjectStore("firebaseLocalStorage", {
            keyPath: "fbase_key",
          });
        };
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction("firebaseLocalStorage", "readwrite");
          const store = tx.objectStore("firebaseLocalStorage");
          store.put({ fbase_key: fbaseKey, value: userValue });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      });
    },
    { fbaseKey, userValue },
  );
}
