// Directus reads are plain REST, so the site builds the URL itself rather than
// pulling in the Directus SDK. Four collections and five reads do not need a
// client library, and a query string is easier to read in a log than an SDK
// call is.
export type CmsQuery = {
  collection: string;
  fields: string[];
  filter?: Record<string, unknown>;
  sort?: string[];
  limit?: number;
};

// Directus accepts a filter either as bracketed parameters or as one JSON
// value. JSON is used here because it survives nesting without any flattening
// code of our own, and because what goes on the wire is then the same shape as
// what the caller wrote.
export function buildItemsUrl(base: string, query: CmsQuery): string {
  // The trailing slash matters. Without it, a base address that carries a path
  // has its last segment replaced instead of appended to.
  const url = new URL(`items/${query.collection}`, base.endsWith("/") ? base : `${base}/`);
  url.searchParams.set("fields", query.fields.join(","));
  if (query.filter) url.searchParams.set("filter", JSON.stringify(query.filter));
  if (query.sort) url.searchParams.set("sort", query.sort.join(","));
  // Compared against undefined, not for truthiness: limit 0 is a real limit.
  if (query.limit !== undefined) url.searchParams.set("limit", String(query.limit));
  return url.toString();
}

export function mergeFilter(
  a: Record<string, unknown> | undefined,
  b: Record<string, unknown>,
): Record<string, unknown> {
  if (!a) return b;
  return { _and: [a, b] };
}
