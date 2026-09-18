// One tag per page's worth of content, not one per collection. The About page
// reads three collections, so a change to any of them invalidates it.
export const TAG_POSTS = "cms:posts";
export const TAG_ABOUT = "cms:about";
// Both legal pages share one tag. A publish carries no kind, so the webhook
// cannot tell which of the two changed.
export const TAG_LEGAL = "cms:legal";
export const TAG_SITE_SETTINGS = "cms:site-settings";

// Any new collection must be added here. A collection that falls through
// returns no tags, and /api/revalidate logs an error rather than reporting
// success for a publish that changed nothing.
export function tagsForCollection(collection: string): string[] {
  switch (collection) {
    case "posts":
      return [TAG_POSTS];
    case "about_page":
    case "faq_entries":
    case "team_members":
      return [TAG_ABOUT];
    case "legal_documents":
      return [TAG_LEGAL];
    case "site_settings":
      return [TAG_SITE_SETTINGS];
    default:
      return [];
  }
}

// revalidatePath targets a route directly, rather than going through the fetch
// tag Next attaches to that route's cache entry. It is the primitive the docs
// recommend for a webhook that needs a prerendered page to update, so every
// collection below is revalidated by both its tag and its path. `/blog/[slug]`
// is a dynamic route: the callback body carries no slug, so every post publish
// revalidates the pattern, which the "page" type applies to every matching
// path rather than the one that changed.
export type RevalidatePathTarget = {
  path: string;
  type?: "page" | "layout";
};

// Kept in sync with tagsForCollection above: same collections, same one place
// to add a new one.
export function pathsForCollection(collection: string): RevalidatePathTarget[] {
  switch (collection) {
    case "posts":
      return [{ path: "/blog" }, { path: "/blog/[slug]", type: "page" }];
    case "about_page":
    case "faq_entries":
    case "team_members":
      return [{ path: "/about" }];
    case "legal_documents":
      return [{ path: "/terms" }, { path: "/privacy" }];
    case "site_settings":
      return [{ path: "/login" }, { path: "/signup" }, { path: "/apply" }];
    default:
      return [];
  }
}
