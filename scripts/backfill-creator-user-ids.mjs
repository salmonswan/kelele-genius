// One-off, idempotent backfill. A Firestore rule change lets a signed-in
// creator read their own creator record via
// resource.data.userId == request.auth.uid, guarded by
// resource.data.userId is string. Every creator document created before the
// userId field existed has userId: null, so that rule permanently locks
// those applicants out of their own dashboard record once it lands. This
// script restores userId by matching the document's email to the Firebase
// Auth account that already owns it, so it only needs to run once per
// affected document.
//
//   FIREBASE_SERVICE_ACCOUNT_PATH=<path to service account json> \
//   node scripts/backfill-creator-user-ids.mjs --project <projectId> [--apply]
//
// Without --apply it reports what it would write and writes nothing.
import { readFileSync } from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";

const args = process.argv.slice(2);
const projectFlag = args.indexOf("--project");
const projectId = projectFlag === -1 ? null : args[projectFlag + 1];
const apply = args.includes("--apply");
const keyPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;

if (!projectId) {
  console.error("Missing --project. Pass the Firebase project id.");
  process.exit(1);
}
if (!keyPath) {
  console.error("Missing FIREBASE_SERVICE_ACCOUNT_PATH.");
  process.exit(1);
}

const sa = JSON.parse(readFileSync(keyPath, "utf8"));
if (sa.project_id !== projectId) {
  // Same guard as migrate-creator-reviews.mjs. Running against the wrong
  // project with the wrong key is otherwise silent: the SDK just writes to
  // whatever project the key belongs to regardless of what --project claims.
  console.error(
    `Service account is for ${sa.project_id} but --project says ${projectId}. Refusing.`,
  );
  process.exit(1);
}

initializeApp({ credential: cert(sa) });
const db = getFirestore();
const auth = getAuth();

function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

// A candidate document is one where userId is null, absent, or not a
// string. All three collapse to a single check: none of those values has
// typeof "string", and a userId that is already a string is exactly the one
// case this script must never touch.
function needsBackfill(data) {
  return typeof data.userId !== "string";
}

async function main() {
  const snap = await db.collection("creators").get();

  // Every uid already claimed by an existing creator document, so a match
  // found for one document in this run can be checked against uids other
  // documents already hold, and against uids this same run has just
  // assigned. Two creator records pointing at one identity is worse than
  // one record with a null field, so a collision is skipped, not resolved.
  const claimedUids = new Set();
  for (const docSnap of snap.docs) {
    const uid = docSnap.data().userId;
    if (typeof uid === "string" && uid.length > 0) {
      claimedUids.add(uid);
    }
  }

  let matched = 0;
  let unmatched = 0;
  let skippedNoEmail = 0;
  let skippedCollision = 0;

  for (const docSnap of snap.docs) {
    const data = docSnap.data();
    if (!needsBackfill(data)) {
      continue;
    }

    const name = typeof data.name === "string" ? data.name : "(no name)";
    const rawEmail = typeof data.email === "string" ? data.email : "";
    const email = rawEmail.trim();

    if (email.length === 0) {
      // No email to look up, and guessing from the name is exactly the
      // kind of fabricated-fallback behaviour this migration must not do.
      console.log(`  ${docSnap.id}: "${name}" <no email> -> skipped, no email`);
      skippedNoEmail += 1;
      continue;
    }

    const normalized = normalizeEmail(email);
    let user;
    try {
      user = await auth.getUserByEmail(normalized);
    } catch (err) {
      if (err.code === "auth/user-not-found") {
        // A normal outcome, not an error: plenty of applicants never
        // created a login.
        console.log(`  ${docSnap.id}: "${name}" <${email}> -> unmatched, no auth account`);
        unmatched += 1;
        continue;
      }
      throw err;
    }

    // getUserByEmail already resolves through Firebase's own case-insensitive
    // email uniqueness, but re-checking the returned address here keeps the
    // match itself pinned to trimmed, lowercased exact equality rather than
    // whatever comparison the SDK does internally.
    if (normalizeEmail(user.email ?? "") !== normalized) {
      console.log(`  ${docSnap.id}: "${name}" <${email}> -> unmatched, no auth account`);
      unmatched += 1;
      continue;
    }

    if (claimedUids.has(user.uid)) {
      console.log(
        `  ${docSnap.id}: "${name}" <${email}> -> skipped, uid ${user.uid} already claimed by another creator document`,
      );
      skippedCollision += 1;
      continue;
    }

    console.log(`  ${docSnap.id}: "${name}" <${email}> -> matched uid ${user.uid}`);
    claimedUids.add(user.uid);
    matched += 1;

    if (apply) {
      await db.collection("creators").doc(docSnap.id).update({ userId: user.uid });
    }
  }

  console.log(
    `${apply ? "Wrote" : "Would write"} ${matched} document(s). ` +
      `matched=${matched} unmatched=${unmatched} skipped(no email)=${skippedNoEmail} skipped(collision)=${skippedCollision}`,
  );
  process.exit(0);
}

await main();
