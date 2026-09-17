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
  });

  if (!response.ok) {
    // The status alone supports a dozen theories. The body usually names the
    // cause in one line, so a slice of it goes into the message.
    const body = (await response.text().catch(() => "")).slice(0, 300);
    throw new Error(
      `CMS read of "${query.collection}" failed: ${response.status} ${response.statusText} ${body}`,
    );
  }

  const parsed = (await response.json()) as DirectusResponse<T>;
  return parsed.data;
}
