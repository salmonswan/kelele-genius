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

// The three positions a picture can take, besides the default full width.
// The editor's align buttons save a position as an inline style. Styles are
// never kept, because an editor could paste any styling at all through them,
// so the position is read out of the style and becomes one of these classes.
// RichText draws them.
export const IMAGE_ALIGN_CLASSES = ["align-left", "align-center", "align-right"] as const;

function alignFromStyle(style: string | undefined): string | null {
  const rules = new Map<string, string>();
  for (const part of (style ?? "").split(";")) {
    const [name, ...rest] = part.split(":");
    if (!name || rest.length === 0) continue;
    rules.set(name.trim().toLowerCase(), rest.join(":").trim().toLowerCase());
  }
  const float = rules.get("float");
  if (float === "left") return "align-left";
  if (float === "right") return "align-right";
  const auto = (v: string | undefined) => v === "auto";
  const margin = rules.get("margin")?.split(/\s+/) ?? [];
  if (
    (auto(rules.get("margin-left")) && auto(rules.get("margin-right"))) ||
    (margin.length >= 2 && auto(margin[1]) && auto(margin[margin.length === 4 ? 3 : 1]))
  ) {
    return "align-center";
  }
  return null;
}

// Directus can put an access token on an asset address when the field is set
// up with one. A token in a public page is readable by every visitor, so it
// is taken off whatever the field says.
function withoutToken(src: string | undefined): string {
  if (!src) return "";
  try {
    const url = new URL(src);
    if (!url.searchParams.has("access_token")) return src;
    url.searchParams.delete("access_token");
    return url.toString();
  } catch {
    return src;
  }
}

export function sanitizeRichText(html: string | null | undefined): string {
  if (!html) return "";

  return sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt", "width", "height", "loading", "class"],
    },
    allowedClasses: { img: [...IMAGE_ALIGN_CLASSES] },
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
      img: (tagName, attribs) => {
        // Rebuilt rather than spread, so a class the editor typed by hand
        // cannot ride along: only the position read from the style survives.
        const next: sanitizeHtml.Attributes = { src: withoutToken(attribs.src), loading: "lazy" };
        for (const key of ["alt", "width", "height"]) if (attribs[key] !== undefined) next[key] = attribs[key];
        const align = alignFromStyle(attribs.style);
        if (align) next.class = align;
        return { tagName: "img", attribs: next };
      },
    },
  });
}
