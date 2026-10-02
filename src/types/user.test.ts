import { describe, expect, it } from "vitest";
import { buildInitials, userFromFirestore, userToFirestore } from "./user";

describe("userFromFirestore", () => {
  it("reads the category list", () => {
    const u = userFromFirestore("uid-1", {
      name: "Tobi",
      email: "tobi@kelele.test",
      role: "creative",
      reviewCategories: ["Photographer", "Illustrator"],
      initials: "TF",
      bookmarks: ["a"],
    });
    expect(u.reviewCategories).toEqual(["Photographer", "Illustrator"]);
    expect(u.isReviewer).toBe(true);
    expect(u.isAdmin).toBe(false);
  });

  it("still honours an old record whose power is its role", () => {
    const u = userFromFirestore("uid-2", { name: "Old Admin", role: "admin" });
    expect(u.isAdmin).toBe(true);
    expect(u.isReviewer).toBe(true);
  });

  it("makes every admin a reviewer, with or without a list", () => {
    const u = userFromFirestore("uid-3", { role: "finder", isAdmin: true });
    expect(u.isReviewer).toBe(true);
    expect(u.reviewCategories).toEqual([]);
  });

  it("does not count the old switch on its own", () => {
    const u = userFromFirestore("uid-4", { role: "creative", isReviewer: true });
    expect(u.isReviewer).toBe(false);
    expect(u.reviewCategories).toEqual([]);
  });

  it("gives an ordinary account neither power", () => {
    const u = userFromFirestore("uid-5", { role: "creative" });
    expect(u.isReviewer).toBe(false);
    expect(u.isAdmin).toBe(false);
  });

  it("ignores a list that is not a list of names", () => {
    const u = userFromFirestore("uid-6", {
      role: "finder",
      isAdmin: "yes",
      reviewCategories: "Photographer",
    });
    expect(u.isAdmin).toBe(false);
    expect(u.reviewCategories).toEqual([]);
    const v = userFromFirestore("uid-6b", { reviewCategories: ["Photographer", 3, ""] });
    expect(v.reviewCategories).toEqual(["Photographer"]);
  });

  it("falls back to finder for an unknown role", () => {
    expect(userFromFirestore("uid-7", { role: "wizard" }).role).toBe("finder");
    expect(userFromFirestore("uid-8", {}).role).toBe("finder");
  });
});

describe("userToFirestore", () => {
  it("writes no power at all", () => {
    const written = userToFirestore({
      name: "Tobi",
      email: "tobi@kelele.test",
      role: "creative",
      isReviewer: true,
      isAdmin: true,
      reviewCategories: ["Photographer"],
      initials: "TF",
      bookmarks: [],
    });
    expect(written).toEqual({
      name: "Tobi",
      email: "tobi@kelele.test",
      role: "creative",
      initials: "TF",
      bookmarks: [],
    });
  });
});

describe("buildInitials", () => {
  it("takes the first two words", () => {
    expect(buildInitials("Solomon Test drive")).toBe("ST");
    expect(buildInitials("Tobi")).toBe("T");
    expect(buildInitials("   ")).toBe("?");
  });
});
