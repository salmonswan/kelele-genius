// Moves contact details off the creator document, in two halves.
//
// A creator's email, phone, WhatsApp number, website, social links and extra
// links used to sit on creators/{id}. The public directory reads that whole
// document without signing in, so they were public. They belong in
// creators/{id}/contact/current, which only members can read.
//
//   --copy   writes the private record for each creator whose document still
//            carries details. It never overwrites one that already exists.
//   --strip  removes the ten fields from the creator document. It refuses a
//            record that has details and no private record.
//
// Run --copy BEFORE the app that reads the private record goes live, and
// --strip AFTER it. Between the two the old app keeps working, because
// nothing has been removed yet.
//
//   FIREBASE_SERVICE_ACCOUNT_PATH=<key> node scripts/migrate-creator-contact.mjs \
//     --project <projectId> --copy|--strip [--apply]
//
// Without --apply it reports what it would do and writes nothing.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// Must agree with CONTACT_FIELDS in src/types/creator-contact.ts.
// scripts/migrate-creator-contact.test.mjs holds the two together.
export const CONTACT_FIELDS = [
  "email", "phone", "whatsapp", "website", "behance", "instagram",
  "youtube", "linkedin", "portfolioOther", "externalLinks",
];

const text = (v) => (typeof v === "string" ? v : "");
const links = (v) =>
  Array.isArray(v)
    ? v.map((l) => ({ label: text(l?.label), url: text(l?.url) }))
    : [];

export function pickContact(data) {
  const out = {};
  for (const f of CONTACT_FIELDS) out[f] = f === "externalLinks" ? links(data[f]) : text(data[f]);
  return out;
}

function hasDetails(contact) {
  return CONTACT_FIELDS.some((f) =>
    f === "externalLinks" ? contact.externalLinks.length > 0 : contact[f].trim().length > 0,
  );
}

/** What --copy should do with one creator. `existing` is the private record, or null. */
export function planCopy(data, existing) {
  if (existing) return { action: "skip", why: "already has a private record" };
  const contact = pickContact(data);
  if (!hasDetails(contact)) return { action: "skip", why: "no contact details on the creator record" };
  return { action: "copy", contact };
}

/** What --strip should do with one creator. `existing` is the private record, or null. */
export function planStrip(data, existing) {
  const fields = CONTACT_FIELDS.filter((f) => f in data);
  if (fields.length === 0) return { action: "skip", why: "nothing to remove" };
  if (hasDetails(pickContact(data)) && !existing) {
    return { action: "refuse", why: "has contact details but no private record. Run --copy first" };
  }
  return { action: "strip", fields };
}

// ── Running it ─────────────────────────────────────────────────────────
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2);
  const flag = (n) => args.includes(`--${n}`);
  const i = args.indexOf("--project");
  const projectId = i === -1 ? null : args[i + 1];
  const keyPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  const copy = flag("copy");
  const strip = flag("strip");
  const apply = flag("apply");

  if (!projectId) {
    console.error("Missing --project. Pass the Firebase project id.");
    process.exit(1);
  }
  if (!keyPath) {
    console.error("Missing FIREBASE_SERVICE_ACCOUNT_PATH.");
    process.exit(1);
  }
  if (copy === strip) {
    console.error("Say which half: --copy or --strip. One at a time.");
    process.exit(1);
  }
  const sa = JSON.parse(readFileSync(keyPath, "utf8"));
  if (sa.project_id !== projectId) {
    console.error(`Service account is for ${sa.project_id} but --project says ${projectId}. Refusing.`);
    process.exit(1);
  }

  const { initializeApp, cert } = await import("firebase-admin/app");
  const { getFirestore, FieldValue } = await import("firebase-admin/firestore");
  initializeApp({ credential: cert(sa) });
  const db = getFirestore();

  const snap = await db.collection("creators").get();
  console.log(`${snap.size} creator record(s) on ${projectId}. Half: ${copy ? "copy" : "strip"}.`);

  const counts = { done: 0, skipped: 0, refused: 0 };
  for (const doc of snap.docs) {
    const data = doc.data();
    const contactRef = doc.ref.collection("contact").doc("current");
    const existingSnap = await contactRef.get();
    const existing = existingSnap.exists ? existingSnap.data() : null;
    // The name only, never a detail: this output ends up in a terminal.
    const who = `${data.name || "(no name)"} (${doc.id})`;

    if (copy) {
      const plan = planCopy(data, existing);
      if (plan.action === "skip") {
        counts.skipped += 1;
        console.log(`  skip   ${who}: ${plan.why}`);
        continue;
      }
      const filled = CONTACT_FIELDS.filter((f) =>
        f === "externalLinks" ? plan.contact.externalLinks.length > 0 : plan.contact[f].trim().length > 0,
      );
      console.log(`  copy   ${who}: ${filled.join(", ")}`);
      if (apply) await contactRef.set({ ...plan.contact, updatedAt: FieldValue.serverTimestamp() });
      counts.done += 1;
    } else {
      const plan = planStrip(data, existing);
      if (plan.action === "skip") {
        counts.skipped += 1;
        continue;
      }
      if (plan.action === "refuse") {
        counts.refused += 1;
        console.log(`  REFUSE ${who}: ${plan.why}`);
        continue;
      }
      console.log(`  strip  ${who}: ${plan.fields.join(", ")}`);
      if (apply) {
        const patch = {};
        for (const f of plan.fields) patch[f] = FieldValue.delete();
        await doc.ref.update(patch);
      }
      counts.done += 1;
    }
  }

  const verb = copy ? "copied" : "stripped";
  console.log(
    apply
      ? `Done. ${counts.done} ${verb}, ${counts.skipped} left alone, ${counts.refused} refused.`
      : `Dry run. ${counts.done} would be ${verb}, ${counts.skipped} left alone, ${counts.refused} refused. Pass --apply to write.`,
  );
  if (counts.refused > 0) process.exit(1);
}
