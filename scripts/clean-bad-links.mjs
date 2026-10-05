// Stored links that the form no longer accepts.
//
// The Links and Uploads steps check every address, so a record holding an
// old value like "my site" cannot be edited at all: the person is stopped on
// a field they did not come to change, by something the product accepted
// from them at the time. The same value renders as a dead link on their
// public profile.
//
// This mends what can be mended and clears only the rest. "www.example.com"
// becomes "https://www.example.com" and is kept; "my site" is not an address
// in any reading and goes. Everything removed is written to a file first, so
// a person can be told what their record used to say.
//
//   node scripts/clean-bad-links.mjs --project staging
//   node scripts/clean-bad-links.mjs --project staging --write
//
// It reports and changes nothing unless given --write, and production needs
// --yes-production on top of that.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// These two must agree with isWebLink and isInstagram in
// src/lib/apply/schema.ts, which is what the form actually enforces.
// scripts/clean-bad-links.test.mjs holds them to it.
const WEB_LINK = /^https?:\/\/[^\s/]+\.[^\s]+$/i;
const HANDLE = /^@?[A-Za-z0-9._]{1,30}$/;

export const isWebLink = (s) => WEB_LINK.test(String(s ?? "").trim());
export const isInstagram = (s) => {
  const v = String(s ?? "").trim();
  if (!v) return true;
  if (/^https?:\/\//i.test(v)) return isWebLink(v);
  return HANDLE.test(v);
};

/**
 * An address the form will accept, or null when there is nothing to save.
 *
 * The only repair made is a missing https://, because that is the one thing
 * a person leaves off an address they otherwise typed correctly. Anything
 * with a space in it, or with no dot, is prose rather than an address.
 */
export function repairLink(raw) {
  const v = String(raw ?? "").trim();
  if (!v) return "";
  if (isWebLink(v)) return v;
  const withScheme = `https://${v.replace(/^\/+/, "")}`;
  return isWebLink(withScheme) ? withScheme : null;
}

// Instagram takes a handle as well as an address, so it is judged by its own
// rule and only an address gets the https:// treatment.
export function repairInstagram(raw) {
  const v = String(raw ?? "").trim();
  if (!v || isInstagram(v)) return v;
  const mended = repairLink(v);
  return mended === null ? null : mended;
}

const LINK_FIELDS = ["website", "youtube", "behance", "linkedin", "portfolioOther"];

/**
 * What to change on one creator record: a patch and a list of what was
 * mended or dropped. Returns null when the record is already fine.
 */
export function cleanCreator(data) {
  const patch = {};
  const notes = [];

  for (const field of LINK_FIELDS) {
    const before = String(data[field] ?? "");
    if (!before.trim()) continue;
    const after = repairLink(before);
    if (after === before) continue;
    patch[field] = after === null ? "" : after;
    notes.push({ field, before, after: patch[field], what: after === null ? "cleared" : "mended" });
  }

  const before = String(data.instagram ?? "");
  if (before.trim()) {
    const after = repairInstagram(before);
    if (after !== before) {
      patch.instagram = after === null ? "" : after;
      notes.push({ field: "instagram", before, after: patch.instagram, what: after === null ? "cleared" : "mended" });
    }
  }

  // A link in the extra list has a name beside it, and a named link with no
  // address is refused just as loudly, so an unmendable one is taken out
  // whole rather than left half there.
  if (Array.isArray(data.externalLinks)) {
    const kept = [];
    let changed = false;
    for (const link of data.externalLinks) {
      const url = String(link?.url ?? "");
      const label = String(link?.label ?? "");
      const after = repairLink(url);
      if (after === null || !after || !label.trim()) {
        notes.push({ field: "externalLinks", before: `${label}: ${url}`, after: "", what: "removed" });
        changed = true;
        continue;
      }
      if (after !== url) {
        notes.push({ field: "externalLinks", before: url, after, what: "mended" });
        changed = true;
      }
      kept.push({ ...link, url: after });
    }
    if (changed) patch.externalLinks = kept;
  }

  const videos = cleanList(data.featuredVideoUrls, "featuredVideoUrls", notes);
  if (videos) patch.featuredVideoUrls = videos;

  if (Array.isArray(data.projects)) {
    let changed = false;
    const projects = data.projects.map((p) => {
      const urls = cleanList(p?.videoUrls, `projects/${p?.title ?? ""}/videoUrls`, notes);
      if (!urls) return p;
      changed = true;
      return { ...p, videoUrls: urls };
    });
    if (changed) patch.projects = projects;
  }

  return notes.length === 0 ? null : { patch, notes };
}

// The fields of a patch that belong to the private contact record,
// creators/{id}/contact/current. The rest stay on the creator document.
// Must agree with CONTACT_FIELDS in src/types/creator-contact.ts.
const CONTACT_PATCH_FIELDS = [...LINK_FIELDS, "instagram", "externalLinks"];

/** Splits one patch into the part for each document. */
export function splitPatch(patch) {
  const contact = {};
  const creator = {};
  for (const [k, v] of Object.entries(patch)) {
    (CONTACT_PATCH_FIELDS.includes(k) ? contact : creator)[k] = v;
  }
  return { contact, creator };
}

function cleanList(list, field, notes) {
  if (!Array.isArray(list)) return null;
  const kept = [];
  let changed = false;
  for (const raw of list) {
    const url = String(raw ?? "");
    if (!url.trim()) {
      changed = true;
      continue;
    }
    const after = repairLink(url);
    if (after === null) {
      notes.push({ field, before: url, after: "", what: "removed" });
      changed = true;
      continue;
    }
    if (after !== url) {
      notes.push({ field, before: url, after, what: "mended" });
      changed = true;
    }
    kept.push(after);
  }
  return changed ? kept : null;
}

// ── Running it ─────────────────────────────────────────────────────────
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2);
  const flag = (n) => args.includes(`--${n}`);
  const value = (n) => {
    const i = args.indexOf(`--${n}`);
    return i === -1 ? null : args[i + 1];
  };

  const PROJECTS = { staging: "kelele-genius-staging", production: "kelele-genius" };
  const which = value("project");
  const projectId = PROJECTS[which];
  if (!projectId) {
    console.error("Say which: --project staging | --project production");
    process.exit(2);
  }
  if (which === "production" && flag("write") && !flag("yes-production")) {
    console.error(
      "Writing to production also needs --yes-production. Run it without --write first and read the list.",
    );
    process.exit(2);
  }

  const sa = JSON.parse(readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT_PATH, "utf-8"));
  if (sa.project_id !== projectId) {
    console.error(`The service account is for ${sa.project_id}, not ${projectId}.`);
    process.exit(2);
  }
  const { initializeApp, cert, getApps } = await import("firebase-admin/app");
  const { getFirestore } = await import("firebase-admin/firestore");
  if (!getApps().length) initializeApp({ credential: cert(sa) });
  const db = getFirestore();

  const snap = await db.collection("creators").get();
  const record = [];
  let touched = 0;
  let mended = 0;
  let lost = 0;

  for (const doc of snap.docs) {
    // Links live in the private contact record now. A creator not moved yet
    // still carries them on its own document, so the private record is laid
    // over the document, and each change is written back where it came from.
    const contactRef = doc.ref.collection("contact").doc("current");
    const contactSnap = await contactRef.get();
    const data = contactSnap.exists ? { ...doc.data(), ...contactSnap.data() } : doc.data();
    const result = cleanCreator(data);
    if (!result) continue;
    touched += 1;
    record.push({ id: doc.id, name: data.name ?? "", notes: result.notes });
    console.log(`\n${data.name || doc.id}  (${doc.id})`);
    for (const n of result.notes) {
      if (n.what === "mended") mended += 1;
      else lost += 1;
      console.log(`  ${n.what.padEnd(7)} ${n.field}: ${JSON.stringify(n.before)} -> ${JSON.stringify(n.after)}`);
    }
    if (flag("write")) {
      const { contact, creator } = splitPatch(result.patch);
      if (contactSnap.exists) {
        if (Object.keys(contact).length > 0) await contactRef.update(contact);
        if (Object.keys(creator).length > 0) await doc.ref.update(creator);
      } else {
        await doc.ref.update(result.patch);
      }
    }
  }

  console.log(`\n${snap.size} records read, ${touched} need changing.`);
  console.log(`  ${mended} addresses mended, ${lost} removed.`);

  if (touched > 0) {
    // Written whether or not anything is saved, so what a record used to say
    // survives the change and a person can be told.
    const path = `bad-links-${projectId}-${new Date().toISOString().slice(0, 10)}.json`;
    writeFileSync(path, JSON.stringify(record, null, 2));
    console.log(`  what they said before is in ${path}`);
  }
  if (!flag("write")) console.log("\nNothing was changed. Add --write to save these.");
}
