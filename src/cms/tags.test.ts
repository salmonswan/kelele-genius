import { describe, expect, it } from "vitest";
import { TAG_ABOUT, TAG_POSTS, pathsForCollection, tagsForCollection } from "./tags";

describe("tagsForCollection", () => {
  it("maps posts to the posts tag", () => {
    expect(tagsForCollection("posts")).toEqual(["cms:posts"]);
  });

  it("maps every collection the about page reads to the about tag", () => {
    expect(tagsForCollection("about_page")).toEqual(["cms:about"]);
    expect(tagsForCollection("faq_entries")).toEqual(["cms:about"]);
    expect(tagsForCollection("team_members")).toEqual(["cms:about"]);
  });

  it("returns no tags for a collection it does not know", () => {
    expect(tagsForCollection("something_new")).toEqual([]);
  });

  it("exports the tag strings the rest of the site expects", () => {
    expect(TAG_POSTS).toBe("cms:posts");
    expect(TAG_ABOUT).toBe("cms:about");
  });
});

describe("pathsForCollection", () => {
  it("maps posts to the blog index and the dynamic post route", () => {
    expect(pathsForCollection("posts")).toEqual([
      { path: "/blog" },
      { path: "/blog/[slug]", type: "page" },
    ]);
  });

  it("maps every collection the about page reads to the about path", () => {
    expect(pathsForCollection("about_page")).toEqual([{ path: "/about" }]);
    expect(pathsForCollection("faq_entries")).toEqual([{ path: "/about" }]);
    expect(pathsForCollection("team_members")).toEqual([{ path: "/about" }]);
  });

  it("returns no paths for a collection it does not know", () => {
    expect(pathsForCollection("something_new")).toEqual([]);
  });

  it("stays in sync with tagsForCollection: every mapped collection has both", () => {
    for (const collection of ["posts", "about_page", "faq_entries", "team_members"]) {
      expect(tagsForCollection(collection).length).toBeGreaterThan(0);
      expect(pathsForCollection(collection).length).toBeGreaterThan(0);
    }
  });
});
