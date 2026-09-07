import "server-only";
import { draftMode } from "next/headers";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import type { QueryParams } from "next-sanity";
import { getReadToken } from "../env";
import { client } from "./client";

// Every caller of sanityFetch on the published path (about, blog, blog/[slug])
// exports `dynamic = "force-dynamic"`, so this request runs fresh on every
// page render regardless of what is passed here; a caching layer that could
// not be reliably invalidated (both revalidateTag and revalidatePath left the
// prerendered route stale, see the /api/revalidate handler) defeated the
// product's promise that a publish appears immediately, and this site's
// traffic is low enough that reading Sanity's CDN on every request is cheap.
// tags and revalidate are still passed so that if a route is ever made
// cacheable again, the fetch is already tagged and timed correctly.
const REVALIDATE_SECONDS = 3600;

// A page that catches a sanityFetch failure and falls back to an empty state
// must NOT do that during the build's initial static generation: there is no
// previously-generated page yet, so the fallback gets written to disk as the
// page and, per the caching model this project uses (no Cache Components),
// survives every redeploy that does not change source. Once the build has
// produced a good page, Next's own ISR handling takes over: per
// "How-tos/incremental-static-regeneration.md#handling-uncaught-exceptions",
// an error while revalidating an already-built page just keeps serving the
// last good copy and retries on the next request, so callers only need this
// check around the catch, not a retry loop of their own.
//
// process.env.NEXT_PHASE is set on the main build process before Next forks
// its static-generation workers, and jest-worker (next/dist/compiled/jest-worker)
// forks those workers with `env: { ...process.env, ... }`, so the value is
// visible from page code running in a worker, not just from next.config.js.
export function isProductionBuildPhase(): boolean {
  return process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD;
}

export async function sanityFetch<T>({
  query,
  params = {},
  tags,
}: {
  query: string;
  params?: QueryParams;
  tags: string[];
}): Promise<T> {
  const { isEnabled } = await draftMode();

  if (isEnabled) {
    const token = getReadToken();
    if (!token) {
      // Loud on purpose. Silently falling back to published content would show
      // an editor the live page and let them believe they were previewing.
      throw new Error(
        "Draft mode is on but SANITY_API_READ_TOKEN is not set, so drafts cannot be read.",
      );
    }
    return client.fetch<T>(query, params, {
      token,
      perspective: "drafts",
      useCdn: false,
      stega: false,
      cache: "no-store",
    });
  }

  // In this Next version fetch is NOT cached by default. Passing next.revalidate
  // is what opts this request into the cache; the tags are what the publish
  // webhook invalidates.
  return client.fetch<T>(query, params, {
    perspective: "published",
    useCdn: true,
    stega: false,
    next: { tags, revalidate: REVALIDATE_SECONDS },
  });
}
