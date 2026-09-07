import { describe, expect, it } from "vitest";
import { TAG_ABOUT, TAG_POSTS, pathsForType, tagsForType } from "./tags";

describe("tagsForType", () => {
  it("maps a post to the posts tag", () => {
    expect(tagsForType("post")).toEqual([TAG_POSTS]);
  });

  it("maps every type the about page reads to the about tag", () => {
    expect(tagsForType("aboutPage")).toEqual([TAG_ABOUT]);
    expect(tagsForType("faq")).toEqual([TAG_ABOUT]);
    expect(tagsForType("teamMember")).toEqual([TAG_ABOUT]);
  });

  it("returns no tags for a type it does not know", () => {
    expect(tagsForType("somethingNew")).toEqual([]);
  });
});

describe("pathsForType", () => {
  it("maps a post to the blog index and the dynamic post route", () => {
    expect(pathsForType("post")).toEqual([
      { path: "/blog" },
      { path: "/blog/[slug]", type: "page" },
    ]);
  });

  it("maps every type the about page reads to the about path", () => {
    expect(pathsForType("aboutPage")).toEqual([{ path: "/about" }]);
    expect(pathsForType("faq")).toEqual([{ path: "/about" }]);
    expect(pathsForType("teamMember")).toEqual([{ path: "/about" }]);
  });

  it("returns no paths for a type it does not know", () => {
    expect(pathsForType("somethingNew")).toEqual([]);
  });

  it("stays in sync with tagsForType: every mapped type has both", () => {
    for (const type of ["post", "aboutPage", "faq", "teamMember"]) {
      expect(tagsForType(type).length).toBeGreaterThan(0);
      expect(pathsForType(type).length).toBeGreaterThan(0);
    }
  });
});
