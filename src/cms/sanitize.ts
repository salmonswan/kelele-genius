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

        // No href at all means the editor inserted a link and never set a
        // target. An empty href resolves to the current page, so that would
        // be a working link to nowhere. An anchor with no attributes is
        // inert and keeps the words.
        if (!href) return { tagName: "a", attribs: {} };

        // A protocol-relative href like //evil.example is another site as far
        // as a browser is concerned, so "starts with http" is the wrong test.
        // An internal path starts with a single slash and no more.
        const internalPath = href.startsWith("/") && !href.startsWith("//");
        // mailto: and tel: hand off to another application. Opening a tab for
        // them leaves an empty one behind.
        const handsOff = /^(mailto|tel):/i.test(href);

        // Annotated rather than inferred. Inference widens the two branches
        // into a union whose no-target branch carries `target?: undefined`,
        // and that does not satisfy the library's Attributes index signature.
        const next: sanitizeHtml.Attributes =
          internalPath || handsOff
            ? { href }
            : { href, target: "_blank", rel: "noopener noreferrer" };

        // The attributes are rebuilt rather than spread over. An editor who
        // set target on an internal link would otherwise keep it, and the
        // rule "internal links stay in this tab" would hold only sometimes.
        return { tagName: "a", attribs: next };
      },
      img: (tagName, attribs) => ({
        tagName: "img",
        attribs: { ...attribs, loading: "lazy" },
      }),
    },
  });
}
