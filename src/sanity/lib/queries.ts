import { defineQuery } from "next-sanity";

export const POSTS_QUERY = defineQuery(`
  *[_type == "post" && defined(slug.current)] | order(publishedAt desc) {
    _id, title, "slug": slug.current, excerpt, publishedAt, authorName, coverImage
  }
`);

export const POST_QUERY = defineQuery(`
  *[_type == "post" && slug.current == $slug][0] {
    _id, title, "slug": slug.current, excerpt, publishedAt, authorName, coverImage, body
  }
`);

// One query, one request. The About page needs three document types and
// splitting them into three fetches would triple its API cost for no gain.
export const ABOUT_QUERY = defineQuery(`{
  "heading": *[_type == "aboutPage"][0].heading,
  "intro": *[_type == "aboutPage"][0].intro,
  "faqs": *[_type == "faq"] | order(order asc) { _id, question, answer },
  "team": *[_type == "teamMember"] | order(order asc) { _id, name, initials, role }
}`);
