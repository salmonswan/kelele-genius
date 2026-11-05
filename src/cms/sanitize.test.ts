import { describe, expect, it } from "vitest";
import { sanitizeRichText } from "./sanitize";

describe("sanitizeRichText", () => {
  it("returns an empty string for null, undefined and empty input", () => {
    expect(sanitizeRichText(null)).toBe("");
    expect(sanitizeRichText(undefined)).toBe("");
    expect(sanitizeRichText("")).toBe("");
  });

  it("keeps the formatting the editor is allowed to produce", () => {
    const html = "<p>Hello <strong>there</strong> and <em>welcome</em></p>";
    expect(sanitizeRichText(html)).toBe(html);
  });

  it("removes a script tag and its contents entirely", () => {
    const out = sanitizeRichText('<p>ok</p><script>alert("x")</script>');
    expect(out).toBe("<p>ok</p>");
    expect(out).not.toContain("alert");
  });

  it("removes an inline event handler while keeping the element", () => {
    const out = sanitizeRichText('<p onclick="steal()">text</p>');
    expect(out).toBe("<p>text</p>");
  });

  it("drops a javascript: link but keeps its text", () => {
    const out = sanitizeRichText('<a href="javascript:alert(1)">click</a>');
    expect(out).not.toContain("javascript:");
    expect(out).toContain("click");
  });

  it("opens an external link in a new tab, with rel set so the new tab cannot reach back", () => {
    const out = sanitizeRichText('<a href="https://example.com">out</a>');
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
  });

  it("leaves an internal link as a plain link, with no target", () => {
    const out = sanitizeRichText('<a href="/apply">apply</a>');
    expect(out).toContain('href="/apply"');
    expect(out).not.toContain("target");
  });

  it("does not let an editor set their own target on an internal link", () => {
    const out = sanitizeRichText('<a href="/apply" target="_blank">apply</a>');
    expect(out).not.toContain("target");
  });

  it("keeps an image and makes it lazy, because body images are below the fold", () => {
    const out = sanitizeRichText('<img src="https://cms.example.test/assets/abc" alt="a horse">');
    expect(out).toContain('src="https://cms.example.test/assets/abc"');
    expect(out).toContain('alt="a horse"');
    expect(out).toContain('loading="lazy"');
  });

  it("removes an iframe, which the editor has no reason to produce", () => {
    expect(sanitizeRichText('<iframe src="https://evil.test"></iframe>')).toBe("");
  });

  it("unwraps a tag it does not allow but keeps the words inside it", () => {
    expect(sanitizeRichText("<section><p>kept</p></section>")).toBe("<p>kept</p>");
  });

  it("treats a protocol-relative link as external, because a browser resolves it to another site", () => {
    const out = sanitizeRichText('<a href="//evil.example">out</a>');
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
  });

  it("leaves an anchor with no href inert rather than linking to the current page", () => {
    const out = sanitizeRichText("<a>unfinished link</a>");
    expect(out).not.toContain("href");
    expect(out).toContain("unfinished link");
  });

  it("keeps a mailto link in the same tab, so no empty tab is left behind", () => {
    const out = sanitizeRichText('<a href="mailto:hello@example.com">mail us</a>');
    expect(out).toContain('href="mailto:hello@example.com"');
    expect(out).not.toContain("target");
  });

  it("keeps a tel link in the same tab", () => {
    const out = sanitizeRichText('<a href="tel:+256700000000">call us</a>');
    expect(out).not.toContain("target");
  });

  describe("picture positions", () => {
    const img = (style: string) => sanitizeRichText(`<p><img src="https://cms.example.test/assets/a.jpg" alt="x" style="${style}"></p>`);

    it("reads the editor's align left, right and centre into a class", () => {
      expect(img("float: left;")).toContain('class="align-left"');
      expect(img("float: right;")).toContain('class="align-right"');
      expect(img("display: block; margin-left: auto; margin-right: auto;")).toContain('class="align-center"');
      expect(img("margin: 0 auto")).toContain('class="align-center"');
    });

    it("leaves a picture with no position full width, with no class", () => {
      const out = sanitizeRichText('<img src="https://cms.example.test/assets/a.jpg" alt="x">');
      expect(out).toBe('<img src="https://cms.example.test/assets/a.jpg" loading="lazy" alt="x" />');
    });

    it("never keeps the style itself, whatever else it carries", () => {
      const out = img("float: left; position: fixed; inset: 0; z-index: 9999; background: url(https://evil.test/x)");
      expect(out).toContain('class="align-left"');
      expect(out).not.toContain("style");
      expect(out).not.toContain("evil");
    });

    it("drops a class typed by hand, including one of the position names", () => {
      expect(sanitizeRichText('<img src="https://cms.example.test/a.jpg" class="align-left fixed inset-0">')).not.toContain("class");
    });

    it("takes an access token off a picture address and keeps the rest of it", () => {
      const out = sanitizeRichText('<img src="https://cms.example.test/assets/a.jpg?width=800&access_token=secret123">');
      expect(out).not.toContain("secret123");
      expect(out).toContain("width=800");
    });

    it("keeps a picture address with no token exactly as it was", () => {
      const src = "https://cms.example.test/assets/a.jpg?width=1200&height=800";
      expect(sanitizeRichText(`<img src="${src}">`)).toContain(`src="${src.replace("&", "&amp;")}"`);
    });
  });
});

