// One-off, idempotent migration. Moves the four reviewer fields off each
// creator document into creators/{id}/review/current, which is the
// admin-only subcollection Task 3 added. The fields have to leave the parent
// document because the Admin SDK bypasses security rules entirely when it
// serves the public profile page, so no rule change can stop it from reading
// them off the parent; removing them from there is the only fix.
//
//   FIREBASE_SERVICE_ACCOUNT_PATH=<path to service account json> \
//   node scripts/migrate-creator-reviews.mjs --project <projectId> [--apply]
//
// Without --apply it reports what it would move and writes nothing.
import { readFileSync } from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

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
  // Running the production migration with the staging key, or the reverse,
  // is otherwise silent: the SDK just writes to whatever project the key
  // belongs to regardless of what --project claims.
  console.error(
    `Service account is for ${sa.project_id} but --project says ${projectId}. Refusing.`,
  );
  process.exit(1);
}

initializeApp({ credential: cert(sa) });
const db = getFirestore();

const FIELDS = ["reviewNotes", "reviewedBy", "reviewedAt", "reapplyAfter"];

async function main() {
  const snap = await db.collection("creators").get();
  let moved = 0;
  let skipped = 0;

  for (const docSnap of snap.docs) {
    const data = docSnap.data();
    const present = FIELDS.filter(
      (f) => typeof data[f] === "string" && data[f].length > 0,
    );
    if (present.length === 0) {
      skipped += 1;
      continue;
    }

    const review = {};
    for (const f of FIELDS) {
      review[f] = typeof data[f] === "string" ? data[f] : "";
    }

    console.log(`  ${docSnap.id}: moving ${present.join(", ")}`);

    if (apply) {
      // Write the copy BEFORE deleting the originals. A failure between the
      // two leaves the data duplicated, which is recoverable, rather than
      // deleted, which is not.
      await db
        .collection("creators")
        .doc(docSnap.id)
        .collection("review")
        .doc("current")
        .set(review, { merge: true });

      const deletions = {};
      for (const f of FIELDS) deletions[f] = FieldValue.delete();
      await db.collection("creators").doc(docSnap.id).update(deletions);
    }
    moved += 1;
  }

  console.log(
    `${apply ? "Moved" : "Would move"} ${moved} document(s); ${skipped} had nothing to move.`,
  );
  process.exit(0);
}

await main();
