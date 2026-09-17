import "server-only";
import { buildItemsUrl, type CmsQuery } from "./url";

// Directus wraps every response in a `data` property. A singleton returns an
// object there and a normal collection returns an array.
type DirectusResponse<T> = { data: T };

export async function readItems<T>({
  base,
  query,
  token,
  tags,
}: {
  base: string;
  query: CmsQuery;
  token: string;
  tags: string[];
}): Promise<T> {
  const url = buildItemsUrl(base, query);

  const response = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    // The three content routes all render per request, so the fetch must not
    // cache and undo that. Tags stay attached in case a route is ever made
    // cacheable again.
    cache: "no-store",
    next: { tags },
    // Ten seconds is long enough for a cold Directus to answer and short
    // enough that a visitor gets the page's own fallback rather than a spinner
    // held open for undici's five minute default. The abort rejects the fetch
    // with an error, which the callers of cmsFetch already catch.
    signal: AbortSignal.timeout(10_000),
  });

  // Read the body once as text. response.text() cannot run after
  // response.json() has already consumed the stream, and the success branch
  // below needs the raw text too when it is not valid JSON.
  const rawBody = await response.text().catch(() => "");

  if (!response.ok) {
    // The status alone supports a dozen theories. The body usually names the
    // cause in one line, so a slice of it goes into the message.
    throw new Error(
      `CMS read of "${query.collection}" failed: ${response.status} ${response.statusText} ${rawBody.slice(0, 300)}`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    // A 200 that is not JSON is usually a proxy or maintenance page in front
    // of Directus, not Directus itself. Say so, or the error surfaces much
    // later as an undefined property on the page.
    throw new Error(
      `CMS read of "${query.collection}" returned a non-JSON body: ${rawBody.slice(0, 300)}`,
    );
  }

  if (!parsed || typeof parsed !== "object" || !("data" in parsed)) {
    throw new Error(`CMS read of "${query.collection}" returned no data property`);
  }

  return (parsed as DirectusResponse<T>).data;
}
