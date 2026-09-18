import type { CmsQuery } from "./url";

// The legal pages are versioned in Directus. Every row of legal_documents is
// one version of one document, and a published version is never edited, only
// replaced by a newer one. That is what keeps the list of versions a true
// record of what wording was live when. The rule is enforced by the Content
// editor's permissions in scripts/cms-schema.mjs, not here.
//
// The kind is also the page's path, so the preview address in the schema
// script can send an editor to /{{kind}}.
export const LEGAL_KINDS = ["terms", "privacy"] as const;
export type LegalKind = (typeof LEGAL_KINDS)[number];

export interface LegalVersion {
  id: string;
  kind: LegalKind;
  status: "draft" | "published";
  title: string;
  body: string;
  published_at: string | null;
  // Only the preview read asks for these two. The public read cannot see
  // date_updated, and does not need it.
  date_created?: string | null;
  date_updated?: string | null;
}

// change_note is deliberately absent. It is an internal note about why a
// version changed, and the public policy cannot read it either.
const PUBLIC_FIELDS = ["id", "kind", "status", "title", "body", "published_at", "date_created"];
const PREVIEW_FIELDS = [...PUBLIC_FIELDS, "date_updated"];

// The public read asks Directus for the newest published version and nothing
// else. cmsFetch adds the published filter itself. Every published version has
// a published_at, because the schema makes the column required, so sorting on
// it never has to place an empty value. The creation date breaks a tie between
// two versions dated the same moment.
//
// The preview read drops the published filter (cmsFetch does that in draft
// mode) and fetches every version of the kind, so pickLegalVersion can choose
// the draft being worked on. That choice is made in code rather than by a
// database sort, so it does not depend on where a database puts empty values.
export function legalDocumentQuery(kind: LegalKind, preview: boolean): CmsQuery {
  return {
    collection: "legal_documents",
    fields: preview ? PREVIEW_FIELDS : PUBLIC_FIELDS,
    filter: { kind: { _eq: kind } },
    sort: ["-published_at", "-date_created"],
    limit: preview ? -1 : 1,
  };
}

// An empty or unparseable date sorts as the oldest possible value, so it can
// never beat a real one by accident.
function time(value: string | null | undefined): number {
  if (!value) return Number.NEGATIVE_INFINITY;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? Number.NEGATIVE_INFINITY : parsed;
}

function newestFirst(a: number, b: number): number {
  if (a === b) return 0;
  return a > b ? -1 : 1;
}

// Which version a page shows.
//
// On the public site: the newest published version by published_at. Drafts
// never qualify, whatever the read returned.
//
// In preview: the draft saved most recently, because that is the one the
// editor has open. The preview pane reloads on every save, so the draft just
// saved is the newest by date_updated. A draft that was never edited since it
// was created has no date_updated, so its creation date stands in. If there
// is no draft at all, preview shows what the public sees.
export function pickLegalVersion(
  rows: LegalVersion[],
  preview: boolean,
): LegalVersion | null {
  if (preview) {
    const drafts = rows.filter((row) => row.status === "draft");
    if (drafts.length > 0) {
      return [...drafts].sort((a, b) =>
        newestFirst(time(a.date_updated ?? a.date_created), time(b.date_updated ?? b.date_created)),
      )[0];
    }
  }

  const published = rows.filter((row) => row.status === "published");
  if (published.length === 0) return null;
  return [...published].sort(
    (a, b) =>
      newestFirst(time(a.published_at), time(b.published_at)) ||
      newestFirst(time(a.date_created), time(b.date_created)),
  )[0];
}

// "April 2026", read in Kampala. Kampala is three hours ahead of UTC, so a
// version dated in the first three hours of a month, Kampala time, still
// carries the previous month in its UTC value. Formatting the raw value would
// show a Kampala reader the wrong month.
const MONTH_YEAR = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "Africa/Kampala",
});

export function formatLastUpdated(value: string | null | undefined): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return MONTH_YEAR.format(parsed);
}
