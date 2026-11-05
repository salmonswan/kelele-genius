import type { CmsQuery } from "./url";

// Sanity used to answer the About page in one query across three document types.
// Directus reads one collection per request, so the About page makes three
// requests instead and runs them together. They go to our own server rather
// than a metered API, so the extra two cost nothing that matters.
export const ABOUT_PAGE_QUERY: CmsQuery = {
  collection: "about_page",
  // The picture's size comes along so the page can reserve its space before
  // it loads, rather than the text below jumping down when it arrives.
  fields: [
    "heading",
    "intro",
    "team_image.id",
    "team_image.width",
    "team_image.height",
    "team_image_alt",
  ],
};

export const FAQ_QUERY: CmsQuery = {
  collection: "faq_entries",
  fields: ["id", "question", "answer"],
  sort: ["sort_order"],
};

export const TEAM_QUERY: CmsQuery = {
  collection: "team_members",
  fields: ["id", "name", "initials", "role"],
  sort: ["sort_order"],
};

const POST_LIST_FIELDS = [
  "id",
  "title",
  "slug",
  "excerpt",
  "published_at",
  "author_name",
  "cover_image",
  "cover_image_alt",
];

// A leading minus means descending, so the newest post comes first.
export const POSTS_QUERY: CmsQuery = {
  collection: "posts",
  fields: POST_LIST_FIELDS,
  sort: ["-published_at"],
};

export function postQuery(slug: string): CmsQuery {
  return {
    collection: "posts",
    fields: [...POST_LIST_FIELDS, "body"],
    filter: { slug: { _eq: slug } },
    limit: 1,
  };
}

export const SITE_SETTINGS_QUERY: CmsQuery = {
  collection: "site_settings",
  fields: ["creator_contact_email"],
};
