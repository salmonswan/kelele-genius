import type { TemplateKey } from "./template";

// The emails an admin reads, edits and sends by hand: a decision, or a
// profile published or taken down apart from one. Pure on purpose.

export type DecisionKind = Extract<
  TemplateKey,
  | "decision_verified"
  | "decision_emerging"
  | "decision_not_yet"
  | "decision_rejected"
  | "visibility_published"
  | "visibility_hidden"
>;

export const DECISION_KINDS: readonly DecisionKind[] = [
  "decision_verified",
  "decision_emerging",
  "decision_not_yet",
  "decision_rejected",
  "visibility_published",
  "visibility_hidden",
];

export function isDecisionKind(v: unknown): v is DecisionKind {
  return typeof v === "string" && (DECISION_KINDS as readonly string[]).includes(v);
}

export function kindForStatus(status: string): DecisionKind | null {
  switch (status) {
    case "verified":
      return "decision_verified";
    case "verifiedEmerging":
      return "decision_emerging";
    case "notYet":
      return "decision_not_yet";
    case "rejected":
      return "decision_rejected";
    default:
      return null;
  }
}

export function kindForVisibility(isPublic: boolean): DecisionKind {
  return isPublic ? "visibility_published" : "visibility_hidden";
}

// Stands where the reason should be when the admin wrote none. It is left in
// the draft on purpose, and checkOutgoing refuses to send while it is there,
// so "we cannot verify you, here is why:" is never followed by nothing.
export const FEEDBACK_MARKER = "[Add specific feedback here]";

/**
 * The feedback part of a decision email: the admin's notes, then the lines
 * picked under "What's missing", then "What would help", one per line. The
 * layout is the approved Not Yet letter's.
 */
export function composeFeedback(
  notes: string,
  missing: readonly string[],
  wouldHelp: string,
): string {
  const picked = missing.map((m) => m.trim()).filter((m) => m.length > 0);
  const help = wouldHelp
    .split("\n")
    .map((l) => l.trim().replace(/^[-•]\s*/, ""))
    .filter((l) => l.length > 0);
  const parts: string[] = [];
  if (notes.trim()) parts.push(notes.trim());
  if (picked.length) parts.push(`What's missing:\n${picked.map((m) => `- ${m}`).join("\n")}`);
  if (help.length) parts.push(`What would help:\n${help.map((l) => `- ${l}`).join("\n")}`);
  return parts.length ? parts.join("\n\n") : FEEDBACK_MARKER;
}

/**
 * What stops an email going out, one line each, ready to show. Empty when
 * it may be sent. This is the last check before a person receives it, so it
 * looks at the final text the admin is about to send, not at the template.
 */
export function checkOutgoing(subject: string, body: string): string[] {
  const problems: string[] = [];
  if (!subject.trim()) problems.push("The subject is empty.");
  if (!body.trim()) problems.push("The email has no text.");
  const left = [...`${subject}\n${body}`.matchAll(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g)].map(
    (m) => `{{${m[1]}}}`,
  );
  if (left.length) {
    problems.push(`These were never filled in: ${[...new Set(left)].join(", ")}.`);
  }
  if (body.includes(FEEDBACK_MARKER)) {
    problems.push(`The feedback still says ${FEEDBACK_MARKER}. Write it, or remove the line.`);
  }
  return problems;
}

/** "2027-01-05" as "5 January 2027". Anything else comes back unchanged. */
export function longDate(isoDay: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDay.trim());
  if (!m) return isoDay;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
