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
