import "server-only";
import { draftMode } from "next/headers";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { readItems } from "./client";
import { cmsUrl, getPreviewToken } from "./env";
import { mergeFilter, type CmsQuery } from "./url";

// A page that catches a read failure and falls back to an empty state must NOT
// do that during the build's initial static generation: there is no previously
// generated page yet, so the fallback gets written to disk as the page and,
// under the caching model this project uses (no Cache Components), survives
// every redeploy that does not change source. Once the build has produced a
// good page, Next's own handling takes over: an error while revalidating an
// already-built page keeps serving the last good copy and retries on the next
// request, so callers only need this check around the catch.
//
// This guard is dormant insurance today, because all three content routes are
// dynamic and none of them renders at build time. Do not delete it. It
// protects the moment any of these routes goes back to being prerendered.
export function isProductionBuildPhase(): boolean {
  return process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD;
}

// The site shows only published items to the public. This is stated in one
// place so no individual query can forget it. It is not the enforcement: the
// Directus public policy filters unpublished items out before a request
// without a token ever sees them. This is the second lock on the same door.
const PUBLISHED_ONLY = { status: { _eq: "published" } };

// about_page and site_settings have no status field, so the published filter
// must not be applied to either. See deploy/cms/schema/README.md: both are
// singletons, one row each, and a draft status there would blank the live
// page rather than hide an edit.
const COLLECTIONS_WITHOUT_STATUS = new Set(["about_page", "site_settings"]);

export async function cmsFetch<T>({
  query,
  tags,
}: {
  query: CmsQuery;
  tags: string[];
}): Promise<T> {
  const { isEnabled } = await draftMode();

  if (isEnabled) {
    const token = getPreviewToken();
    if (!token) {
      // Loud on purpose. Silently falling back to published content would show
      // an editor the live page and let them believe they were previewing.
      throw new Error(
        "Draft mode is on but CMS_PREVIEW_TOKEN is not set, so drafts cannot be read.",
      );
    }
    return readItems<T>({ base: cmsUrl, query, token, tags });
  }

  const filter = COLLECTIONS_WITHOUT_STATUS.has(query.collection)
    ? query.filter
    : mergeFilter(query.filter, PUBLISHED_ONLY);

  return readItems<T>({ base: cmsUrl, query: { ...query, filter }, token: "", tags });
}
