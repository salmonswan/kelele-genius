import "server-only";
import { draftMode } from "next/headers";
import type { QueryParams } from "next-sanity";
import { getReadToken } from "../env";
import { client } from "./client";

// Backstop only. The publish webhook is what makes an edit appear promptly;
// this hour guarantees the site cannot serve stale content forever if the
// webhook is misconfigured, deleted, or quietly failing.
const REVALIDATE_SECONDS = 3600;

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
