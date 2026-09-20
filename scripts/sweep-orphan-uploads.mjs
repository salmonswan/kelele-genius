// Pictures that nothing points at any more.
//
// A picture is uploaded the moment it is picked, which is what keeps Submit
// quick, but it means a picture that is then removed, replaced, or simply
// abandoned halfway through the form stays in storage with nothing
// referring to it. The browser cannot tidy up after itself: storage.rules
// grants create and no delete, on purpose, so that nobody can wipe the
// pictures on their own live profile.
//
// So the tidying happens here, with the Admin SDK, and only for files old
// enough that no half-finished application could still be holding them.
//
//   node scripts/sweep-orphan-uploads.mjs --project staging
//   node scripts/sweep-orphan-uploads.mjs --project staging --delete
//
// It REPORTS by default and deletes nothing. --delete is the only way to
// remove anything, and production has to be named outright twice.
import { readFileSync } from "node:fs";
import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const value = (name) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? null : args[i + 1];
};

const PROJECTS = {
  staging: "kelele-genius-staging",
  production: "kelele-genius",
};

const which = value("project");
const projectId = PROJECTS[which];
if (!projectId) {
  console.error("Say which: --project staging | --project production");
  process.exit(2);
}
// Production holds real people's portfolios. Deleting there is two separate
// statements of intent, never a flag someone can half-type.
if (which === "production" && flag("delete") && !flag("yes-production")) {
  console.error(
    "Deleting on production also needs --yes-production. Run it without --delete first and read the list.",
  );
  process.exit(2);
}

const sa = JSON.parse(readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT_PATH, "utf-8"));
if (sa.project_id !== projectId) {
  console.error(`The service account is for ${sa.project_id}, not ${projectId}.`);
  process.exit(2);
}
if (!getApps().length) initializeApp({ credential: cert(sa) });
const db = getFirestore();
const bucket = getStorage().bucket(`${projectId}.firebasestorage.app`);

// An application being filled in right now is holding pictures that no
// record points at yet. Anything younger than this is left alone.
const DAYS = Number(value("older-than") ?? 7);
const cutoff = Date.now() - DAYS * 24 * 60 * 60 * 1000;

// Every address any creator record refers to. Read as text and matched by
// storage path, because a download address carries a query string and can be
// written more than one way.
function pathsIn(value, found) {
  if (typeof value === "string") {
    const m = value.match(/\/o\/([^?]+)/);
    if (m) found.add(decodeURIComponent(m[1]));
    return;
  }
  if (Array.isArray(value)) {
    for (const v of value) pathsIn(v, found);
    return;
  }
  if (value && typeof value === "object") {
    for (const v of Object.values(value)) pathsIn(v, found);
  }
}

const referenced = new Set();
const creators = await db.collection("creators").get();
for (const doc of creators.docs) pathsIn(doc.data(), referenced);
// The private answers name which gallery pictures were made with AI, by
// address, so they count as references too.
const answers = await db.collectionGroup("application").get();
for (const doc of answers.docs) pathsIn(doc.data(), referenced);

const [files] = await bucket.getFiles({ prefix: "creator-applications/" });

let kept = 0;
let young = 0;
const orphans = [];
let orphanBytes = 0;
for (const file of files) {
  if (referenced.has(file.name)) {
    kept += 1;
    continue;
  }
  const created = Date.parse(file.metadata.timeCreated);
  if (!(created < cutoff)) {
    young += 1;
    continue;
  }
  orphans.push(file);
  orphanBytes += Number(file.metadata.size ?? 0);
}

const mb = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`;
console.log(`${projectId}: ${files.length} pictures stored`);
console.log(`  ${kept} still used by a profile`);
console.log(`  ${young} too recent to judge (under ${DAYS} days)`);
console.log(`  ${orphans.length} used by nothing, ${mb(orphanBytes)}`);

if (orphans.length === 0) process.exit(0);

for (const f of orphans.slice(0, 20)) {
  console.log(`    ${f.name}  ${mb(Number(f.metadata.size ?? 0))}  ${f.metadata.timeCreated}`);
}
if (orphans.length > 20) console.log(`    ...and ${orphans.length - 20} more`);

if (!flag("delete")) {
  console.log(`\nNothing was deleted. Add --delete to remove these ${orphans.length}.`);
  process.exit(0);
}

let removed = 0;
for (const f of orphans) {
  try {
    await f.delete();
    removed += 1;
  } catch (err) {
    console.error(`  could not delete ${f.name}: ${err.message}`);
  }
}
console.log(`\nDeleted ${removed} of ${orphans.length}, freeing about ${mb(orphanBytes)}.`);
