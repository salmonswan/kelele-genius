import { DEFAULT_TEMPLATES } from "./defaults";
import type { Template, TemplateKey } from "./template";

// The decisions behind sending an email exactly once and choosing its
// wording. Pure on purpose, so they are unit tested without Firebase.

export interface MailRecord {
  status: string;
  at: Date;
}

// How long a "sending" record is trusted. A send takes a few seconds. One
// still marked "sending" after this long was abandoned by a server that
// stopped, and must be tried again or the email would never go.
const STALE_AFTER_MS = 10 * 60 * 1000;

/**
 * Whether to send, given what the log already holds for this creator and
 * this email. The caller reads the record and writes its claim inside one
 * transaction, so two requests arriving together cannot both be told "send".
 */
export function claimDecision(existing: MailRecord | null, now: Date): "send" | "skip" {
  if (!existing) return "send";
  if (existing.status === "sent") return "skip";
  if (existing.status === "failed") return "send";
  return now.getTime() - existing.at.getTime() > STALE_AFTER_MS ? "send" : "skip";
}

/** The CMS copy when it is usable, the built-in one otherwise. */
export function pickTemplate(
  key: TemplateKey,
  fromCms: Template | null,
): { template: Template; source: "cms" | "built-in" } {
  if (fromCms && fromCms.subject.trim().length > 0 && fromCms.body.trim().length > 0) {
    return { template: fromCms, source: "cms" };
  }
  return { template: DEFAULT_TEMPLATES[key], source: "built-in" };
}

export function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0] || "there";
}
