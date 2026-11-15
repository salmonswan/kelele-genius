// Turning a template into an email. Pure on purpose: no Firebase and no
// network, so it is unit tested without an env file.

// One per email the app sends to an applicant. The CMS holds an editable
// copy of each under the same key, and src/lib/mail/defaults.ts holds the
// built-in copy used when the CMS cannot be reached.
export const TEMPLATE_KEYS = [
  "confirm_address",
  "password_reset",
  "received",
  "review_started",
  "decision_verified",
  "decision_emerging",
  "decision_not_yet",
  "decision_rejected",
  "visibility_published",
  "visibility_hidden",
  "reapply_reminder",
] as const;
export type TemplateKey = (typeof TEMPLATE_KEYS)[number];

export interface Template {
  subject: string;
  body: string;
}

export type TemplateVars = Partial<
  Record<
    | "name"
    | "first_name"
    | "skill"
    | "site_url"
    | "dashboard_url"
    | "reapply_date"
    | "feedback"
    | "link",
    string
  >
>;

/**
 * Fills {{placeholders}}. One pass over the template, so a value that itself
 * contains braces is never expanded a second time. A placeholder the app
 * does not know is left exactly as typed and reported, so a typo made in the
 * CMS shows in the admin's preview and is not swallowed into a blank.
 */
export function fillTemplate(
  text: string,
  vars: Record<string, string | undefined>,
): { text: string; unknown: string[] } {
  const unknown: string[] = [];
  const out = text.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (whole, name: string) => {
    const value = vars[name];
    if (value === undefined) {
      if (!unknown.includes(name)) unknown.push(name);
      return whole;
    }
    return value;
  });
  return { text: out, unknown };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// An address in the text becomes a link. Everything is escaped first, so the
// only markup in the result is what this function adds.
function linkify(escaped: string): string {
  return escaped.replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g, (url) => `<a href="${url}">${url}</a>`);
}

function toHtml(plain: string): string {
  const paragraphs = plain
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0)
    .map((p) => `<p>${linkify(escapeHtml(p)).replace(/\n/g, "<br>")}</p>`)
    .join("\n");
  return `<!doctype html>
<html><body style="font-family:Arial,sans-serif;color:#1a1a1a;line-height:1.5">
${paragraphs}
</body></html>`;
}

/**
 * The subject, the plain text and the HTML of one email. The body is plain
 * text with a blank line between paragraphs, which is what an editor types
 * in the CMS and what an admin edits before sending.
 */
export function renderEmail(
  template: Template,
  vars: Record<string, string | undefined>,
): { subject: string; plainText: string; html: string; unknown: string[] } {
  const subject = fillTemplate(template.subject, vars);
  const body = fillTemplate(template.body, vars);
  return {
    // A line break in a subject could be read as the start of another
    // header, so none survives.
    subject: subject.text.replace(/[\r\n]+/g, " ").trim(),
    plainText: body.text,
    html: toHtml(body.text),
    unknown: [...new Set([...subject.unknown, ...body.unknown])],
  };
}
