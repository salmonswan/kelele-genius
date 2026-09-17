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
});
