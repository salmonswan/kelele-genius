// One tag per page's worth of content, not one per document. The About page
// reads three document types in a single query, so all three invalidate it.
export const TAG_POSTS = "sanity:posts";
export const TAG_ABOUT = "sanity:about";

// Any new document type must be added here. A type that falls through returns
// no tags, and /api/revalidate logs an error rather than reporting success for
// a publish that changed nothing.
export function tagsForType(type: string): string[] {
  switch (type) {
    case "post":
      return [TAG_POSTS];
    case "aboutPage":
    case "faq":
    case "teamMember":
      return [TAG_ABOUT];
    default:
      return [];
  }
}

// revalidatePath targets a specific prerendered route directly, rather than
// going through the fetch tag Next attaches to that route's own cache entry.
// It is the primitive the docs recommend for a webhook that needs a
// prerendered page to update ("prefer revalidating entire paths"), so every
// document type below is revalidated by both its tag and its path. `/blog/
// [slug]` is a dynamic route: since the webhook body carries no slug, every
// post publish revalidates the pattern, which the "page" type applies to
// every matching path rather than the specific one that changed.
export type RevalidatePathTarget = {
  path: string;
  type?: "page" | "layout";
};

// Kept in sync with tagsForType above: same document types, same one place
// to add a new type.
export function pathsForType(type: string): RevalidatePathTarget[] {
  switch (type) {
    case "post":
      return [{ path: "/blog" }, { path: "/blog/[slug]", type: "page" }];
    case "aboutPage":
    case "faq":
    case "teamMember":
      return [{ path: "/about" }];
    default:
      return [];
  }
}
