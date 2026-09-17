import { describe, expect, it } from "vitest";
import { resolveRedirectTarget } from "./redirect-target";

describe("resolveRedirectTarget", () => {
  it("keeps an ordinary path", () => {
    expect(resolveRedirectTarget("/about")).toBe("/about");
  });

  it("keeps the query string and the fragment", () => {
    expect(resolveRedirectTarget("/blog?page=2#top")).toBe("/blog?page=2#top");
  });

  it("falls back to the home page when nothing was asked for", () => {
    expect(resolveRedirectTarget(null)).toBe("/");
    expect(resolveRedirectTarget("")).toBe("/");
  });

  it("refuses an absolute address on another site", () => {
    expect(resolveRedirectTarget("https://evil.example/steal")).toBe("/");
  });

  it("refuses a bare hostname, which is not the shape a same-site target has", () => {
    expect(resolveRedirectTarget("evil.example")).toBe("/");
  });

  it("refuses a protocol-relative address, which a browser reads as another site", () => {
    expect(resolveRedirectTarget("//evil.example")).toBe("/");
  });

  it("refuses a backslash variant, which the URL parser normalises to the same thing", () => {
    expect(resolveRedirectTarget("/\\evil.example")).toBe("/");
    expect(resolveRedirectTarget("/\\/evil.example")).toBe("/");
  });

  // These pin the shape of the implementation, not just its answer on the
  // obvious inputs. A version that merely refused the prefixes "//", "/\" and
  // "/\/" would pass every test above and let all three of these through. The
  // URL parser strips a tab, a newline and a carriage return before it parses,
  // so "/\t/evil.example" is "//evil.example" by the time a browser resolves
  // it, and that is another site. Comparing the resolved origin is what
  // catches them, so any rewrite that goes back to matching prefixes has to
  // fail here.
  it("refuses a tab hidden between the leading slashes", () => {
    expect(resolveRedirectTarget("/\t/evil.example")).toBe("/");
  });

  it("refuses a newline hidden between the leading slashes", () => {
    expect(resolveRedirectTarget("/\n/evil.example")).toBe("/");
  });

  it("refuses a carriage return hidden before a protocol-relative address", () => {
    expect(resolveRedirectTarget("/\r//evil.example")).toBe("/");
  });

  it("refuses the same trick spelled with a backslash", () => {
    expect(resolveRedirectTarget("/\t\\evil.example")).toBe("/");
    expect(resolveRedirectTarget("/\r\n/evil.example")).toBe("/");
  });
});
