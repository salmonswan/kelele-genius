#!/usr/bin/env node
// Moves the Terms and Conditions and the Privacy Policy out of the code and
// into Directus, as the first published version of each.
//
// The wording is in scripts/legal-first-versions, converted word for word from
// the INTRO and SECTIONS constants the two page files held until this move.
// Those files are the record of what was live before the CMS took over, so
// they are kept after the move rather than deleted.
//
// Usage:
//   CMS_URL=https://cms-staging.fikia.app \
//   CMS_ADMIN_TOKEN="$(pass show fikia/kelele-cms/admin-token-staging)" \
//   node scripts/migrate-legal.mjs
//
// The token is read from the environment, never from an argument, because
// arguments are visible to every process on the host through ps.
//
// Safe to run again. A kind that already has any version is left alone, so a
// second run creates nothing, and a run after an editor has published a newer
// version cannot slip the old wording back in as a fresh row.
//
// Run scripts/cms-schema.mjs first. It creates the collection this writes to.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

// 1 April 2026, midnight in Kampala. The pages said "Last updated: April
// 2026", and this is the start of that month where the readers are.
const PUBLISHED_AT = "2026-04-01T00:00:00+03:00";
const CHANGE_NOTE =
  "Moved from the code, word for word. This is the wording the site showed when the legal pages moved into the CMS.";

const FIRST_VERSIONS = [
  { kind: "terms", title: "Terms and Conditions", file: "terms.html" },
  { kind: "privacy", title: "Privacy Policy", file: "privacy.html" },
];

function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing ${name}. See the usage note at the top of this file.`);
    process.exit(1);
  }
  return value;
}

const base = requireEnv("CMS_URL").replace(/\/+$/, "");
const token = requireEnv("CMS_ADMIN_TOKEN");

async function must(method, path, body) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  if (!response.ok) {
    // The body names the cause where a status alone would not.
    throw new Error(`${method} ${path} failed: ${response.status} ${text.slice(0, 400)}`);
  }
  return text ? JSON.parse(text).data : null;
}

async function main() {
  let created = 0;
  for (const version of FIRST_VERSIONS) {
    const existing = await must(
      "GET",
      `/items/legal_documents?filter[kind][_eq]=${version.kind}&fields=id,status,change_note&limit=-1`,
    );
    if (existing.length > 0) {
      const ours = existing.some((row) => row.change_note === CHANGE_NOTE);
      console.log(
        `found   ${version.kind}: ${existing.length} version(s) already, ` +
          (ours ? "including the one moved from the code" : "none of them the one moved from the code") +
          ". Nothing added.",
      );
      continue;
    }

    const body = readFileSync(join(here, "legal-first-versions", version.file), "utf8");
    const row = await must("POST", "/items/legal_documents", {
      kind: version.kind,
      status: "published",
      title: version.title,
      body,
      published_at: PUBLISHED_AT,
      change_note: CHANGE_NOTE,
    });
    created += 1;
    console.log(`created ${version.kind}: first published version ${row.id}`);
  }
  console.log("");
  console.log(created === 0 ? "Nothing changed." : `created ${created}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
