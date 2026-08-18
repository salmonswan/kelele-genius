import { describe, expect, it } from "vitest";
import { TAG_ABOUT, TAG_POSTS, tagsForType } from "./tags";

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
