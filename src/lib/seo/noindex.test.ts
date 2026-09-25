import { describe, expect, it } from "vitest";
import { NOINDEX_HEADER, noindexValue } from "./noindex";

describe("noindexValue", () => {
  it("asks search engines to stay away when NOINDEX is true", () => {
    expect(noindexValue({ NOINDEX: "true" })).toBe("noindex, nofollow, noarchive");
  });

  // The half that is never written and is where the outage lives. A guard that
  // refuses everywhere would take the real site out of search results, which
  // is worse than staging being listed.
  it("says nothing when NOINDEX is unset", () => {
    expect(noindexValue({})).toBeNull();
  });

  it("says nothing when NOINDEX is false", () => {
    expect(noindexValue({ NOINDEX: "false" })).toBeNull();
  });

  // An empty value is what an unresolved setting looks like, and it must read
  // as off rather than as on.
  it("says nothing when NOINDEX is empty", () => {
    expect(noindexValue({ NOINDEX: "" })).toBeNull();
  });

  it("names the header once, so the proxy and a test cannot disagree", () => {
    expect(NOINDEX_HEADER).toBe("x-robots-tag");
  });
});
