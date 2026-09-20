// One-off, idempotent migration. Splits what an account IS from what it MAY
// DO: every user with role "admin" gets isAdmin and isReviewer, and their
// role becomes "creative" if they hold a creator record, otherwise "finder".
//
// The old role is still accepted by the rules and the app while this runs,
// so an account is never without its powers for a moment. Deploy the rules
// and the app first, then run this, then the "role == 'admin'" halves can go.
//
//   FIREBASE_SERVICE_ACCOUNT_PATH=<path to service account json> \
//   node scripts/migrate-admin-permissions.mjs --project <projectId> [--apply]
//
// Without --apply it reports what it would change and writes nothing.
import { readFileSync } from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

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
  console.error(
    `Service account is for ${sa.project_id} but --project says ${projectId}. Refusing.`,
  );
  process.exit(1);
}

initializeApp({ credential: cert(sa) });
const db = getFirestore();

const admins = await db.collection("users").where("role", "==", "admin").get();
console.log(`${admins.size} account(s) with the old admin role on ${projectId}.`);

let changed = 0;
for (const doc of admins.docs) {
  const creators = await db
    .collection("creators")
    .where("userId", "==", doc.id)
    .limit(1)
    .get();
  const role = creators.empty ? "finder" : "creative";
  const patch = { role, isAdmin: true, isReviewer: true };
  console.log(`  ${doc.data().email ?? doc.id}: role admin -> ${role}, isAdmin and isReviewer set`);
  if (apply) await doc.ref.update(patch);
  changed++;
}

// Anyone already carrying isAdmin must carry isReviewer too, or an admin
// made before this migration would fail a reviewer check.
const flagged = await db.collection("users").where("isAdmin", "==", true).get();
for (const doc of flagged.docs) {
  if (doc.data().isReviewer === true) continue;
  console.log(`  ${doc.data().email ?? doc.id}: isAdmin without isReviewer, adding it`);
  if (apply) await doc.ref.update({ isReviewer: true });
  changed++;
}

console.log(
  apply
    ? `Done. ${changed} account(s) updated.`
    : `Dry run. ${changed} account(s) would change. Pass --apply to write.`,
);
