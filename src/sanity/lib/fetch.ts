import "server-only";
import { draftMode } from "next/headers";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import type { QueryParams } from "next-sanity";
import { getReadToken } from "../env";
import { client } from "./client";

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

  // Every caller of sanityFetch on the published path (about, blog,
  // blog/[slug]) exports `dynamic = "force-dynamic"`, so the page itself
  // already re-renders on every request; the fetch must not undo that by
  // caching the data it reads. `cache: "no-store"` is the explicit opt out
  // ("Caching (Previous Model)": fetch is not cached by default, and
  // "force-cache" is what opts a request in, so this states the default
  // outright instead of relying on it). This replaced a `next.revalidate`
  // fetch cache: tag invalidation itself was confirmed working end to end
  // against the deployed standalone server, but useCdn's read from
  // apicdn.sanity.io is eventually consistent, so a re-render triggered
  // right after the publish webhook could refetch a still-stale value and
  // cache it for the full lifetime (see README's "How publishing reaches the
  // live site"). Reading per request instead of caching sidesteps that race.
  // useCdn stays true because a request on every page load is still cheap
  // against Sanity's CDN quota; tags stay attached in case a route is ever
  // made cacheable again, but /api/revalidate's revalidateTag call is
  // otherwise a no-op here.
  return client.fetch<T>(query, params, {
    perspective: "published",
    useCdn: true,
    stega: false,
    cache: "no-store",
    next: { tags },
  });
}
