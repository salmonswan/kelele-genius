import sanitizeHtml from "sanitize-html";

// This is the only place CMS HTML becomes trusted enough to render, so the
// lists below say what a page is ALLOWED to contain rather than what to strip.
// A list of things to strip is always missing the next one.
//
// Directus stores whatever its editor produced, and an editor pasting from a
// word processor carries markup nobody intended. Everything outside these
// lists is dropped, and the words inside a dropped tag are kept.
const ALLOWED_TAGS = [
  "p",
  "h2",
  "h3",
  "blockquote",
  "ul",
  "ol",
  "li",
  "strong",
  "em",
  "a",
  "img",
  "br",
];

export function sanitizeRichText(html: string | null | undefined): string {
  if (!html) return "";

  return sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt", "width", "height", "loading"],
    },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    // An image loaded over a scheme we do not control is not worth the risk,
    // and every image the editor inserts comes from Directus over https.
    allowedSchemesByTag: { img: ["http", "https"] },
    transformTags: {
      a: (tagName, attribs) => {
        const href = attribs.href ?? "";
        const external = /^https?:\/\//i.test(href);
        return {
          tagName: "a",
          // The attributes are rebuilt rather than spread over. An editor who
          // set target on an internal link would otherwise keep it, and the
          // rule "internal links stay in this tab" would hold only sometimes.
          attribs: external
            ? { href, target: "_blank", rel: "noopener noreferrer" }
            : { href },
        };
      },
      img: (tagName, attribs) => ({
        tagName: "img",
        attribs: { ...attribs, loading: "lazy" },
      }),
    },
  });
}
