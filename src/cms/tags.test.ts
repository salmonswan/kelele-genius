import { describe, expect, it } from "vitest";
import { TAG_ABOUT, TAG_LEGAL, TAG_POSTS, pathsForCollection, tagsForCollection } from "./tags";

describe("tagsForCollection", () => {
  it("maps posts to the posts tag", () => {
    expect(tagsForCollection("posts")).toEqual(["cms:posts"]);
  });

  it("maps every collection the about page reads to the about tag", () => {
    expect(tagsForCollection("about_page")).toEqual(["cms:about"]);
    expect(tagsForCollection("faq_entries")).toEqual(["cms:about"]);
    expect(tagsForCollection("team_members")).toEqual(["cms:about"]);
  });

  it("maps legal_documents to the legal tag", () => {
    expect(tagsForCollection("legal_documents")).toEqual(["cms:legal"]);
  });

  it("returns no tags for a collection it does not know", () => {
    expect(tagsForCollection("something_new")).toEqual([]);
  });

  it("maps site_settings to its own tag", () => {
    expect(tagsForCollection("site_settings")).toEqual(["cms:site-settings"]);
  });

  it("exports the tag strings the rest of the site expects", () => {
    expect(TAG_POSTS).toBe("cms:posts");
    expect(TAG_ABOUT).toBe("cms:about");
    expect(TAG_LEGAL).toBe("cms:legal");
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

  it("maps legal_documents to both legal pages, since a publish does not say which kind changed", () => {
    expect(pathsForCollection("legal_documents")).toEqual([{ path: "/terms" }, { path: "/privacy" }]);
  });

  it("returns no paths for a collection it does not know", () => {
    expect(pathsForCollection("something_new")).toEqual([]);
  });

  it("revalidates the pages that show the creator contact", () => {
    expect(pathsForCollection("site_settings")).toEqual([
      { path: "/login" },
      { path: "/signup" },
      { path: "/apply" },
    ]);
  });

  it("stays in sync with tagsForCollection: every mapped collection has both", () => {
    for (const collection of [
      "posts",
      "about_page",
      "faq_entries",
      "team_members",
      "legal_documents",
      "site_settings",
    ]) {
      expect(tagsForCollection(collection).length).toBeGreaterThan(0);
      expect(pathsForCollection(collection).length).toBeGreaterThan(0);
    }
  });
});
