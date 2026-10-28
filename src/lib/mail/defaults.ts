import type { Template, TemplateKey } from "./template";
import stored from "./defaults.json";

// The built-in copy of every email, in defaults.json beside this file.
// Editors change the wording in the CMS, in the email_templates collection.
// This copy is what goes out when the CMS cannot be reached or holds no
// published template for a key, so an outage there never stops an email.
//
// It is JSON, not code, so that scripts/cms-schema.mjs can read the same
// file to give the CMS its first copy of each template. One source, and the
// two cannot drift.
//
// decision_not_yet is the letter that was approved before this existed,
// word for word, with the new signature.
//
// Every email is signed the same way. The owner chose "Genius Team" on
// 2026-10-05, and replies go to genius@kelelecollective.org.
export const SIGNATURE = "Genius Team";

export const DEFAULT_TEMPLATES: Record<TemplateKey, Template> = stored;
