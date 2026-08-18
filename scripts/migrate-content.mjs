// One-off, idempotent content migration.
//
//   SANITY_WRITE_TOKEN=<editor token> node scripts/migrate-content.mjs --dataset staging
//
// The write token is passed inline on purpose. It is never written into any
// .env file, never a build arg, and never needed by the running app.
import { createClient } from "@sanity/client";
import { SEED_DOCUMENTS } from "./seed-content.mjs";

const args = process.argv.slice(2);
const datasetFlag = args.indexOf("--dataset");
const dataset = datasetFlag === -1 ? null : args[datasetFlag + 1];
const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
const token = process.env.SANITY_WRITE_TOKEN;

if (!dataset) {
  console.error("Missing --dataset. Pass either 'staging' or 'production'.");
  process.exit(1);
}
if (!projectId) {
  console.error("Missing NEXT_PUBLIC_SANITY_PROJECT_ID in the environment.");
  process.exit(1);
}
if (!token) {
  console.error(
    "Missing SANITY_WRITE_TOKEN. Pass an Editor token inline, do not put it in .env.",
  );
  process.exit(1);
}

const client = createClient({
  projectId,
  dataset,
  token,
  apiVersion: "2026-08-01",
  useCdn: false,
});

const tx = SEED_DOCUMENTS.reduce(
  (transaction, doc) => transaction.createOrReplace(doc),
  client.transaction(),
);

// The count is the whole safeguard here: "wrote 8" and "wrote 0" must not look
// the same on the way out.
console.log(`Writing ${SEED_DOCUMENTS.length} documents to ${projectId}/${dataset}`);
for (const doc of SEED_DOCUMENTS) {
  console.log(`  ${doc._type.padEnd(12)} ${doc._id}`);
}

try {
  await tx.commit();
  console.log(`Done. ${SEED_DOCUMENTS.length} documents written to ${dataset}.`);
} catch (error) {
  console.error(`Migration failed against ${dataset}:`, error.message);
  process.exitCode = 1;
}
