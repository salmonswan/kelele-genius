import { describe, expect, it } from "vitest";
import { buildInitials, userFromFirestore, userToFirestore } from "./user";

describe("userFromFirestore", () => {
  it("reads the new shape", () => {
    const u = userFromFirestore("uid-1", {
      name: "Tobi",
      email: "tobi@kelele.test",
      role: "creative",
      isReviewer: true,
      isAdmin: true,
      initials: "TF",
      bookmarks: ["a"],
    });
    expect(u.role).toBe("creative");
    expect(u.isReviewer).toBe(true);
    expect(u.isAdmin).toBe(true);
  });

  it("still honours an old record whose power is its role", () => {
    const u = userFromFirestore("uid-2", { name: "Old Admin", role: "admin" });
    expect(u.isAdmin).toBe(true);
    expect(u.isReviewer).toBe(true);
  });

  it("makes every admin a reviewer", () => {
    const u = userFromFirestore("uid-3", { role: "finder", isAdmin: true });
    expect(u.isReviewer).toBe(true);
  });

  it("keeps a reviewer out of admin", () => {
    const u = userFromFirestore("uid-4", { role: "creative", isReviewer: true });
    expect(u.isReviewer).toBe(true);
    expect(u.isAdmin).toBe(false);
  });

  it("gives an ordinary account neither power", () => {
    const u = userFromFirestore("uid-5", { role: "creative" });
    expect(u.isReviewer).toBe(false);
    expect(u.isAdmin).toBe(false);
  });

  it("does not take a power from a value that is not true", () => {
    const u = userFromFirestore("uid-6", { role: "finder", isAdmin: "yes", isReviewer: 1 });
    expect(u.isAdmin).toBe(false);
    expect(u.isReviewer).toBe(false);
  });

  it("falls back to finder for an unknown role", () => {
    expect(userFromFirestore("uid-7", { role: "wizard" }).role).toBe("finder");
    expect(userFromFirestore("uid-8", {}).role).toBe("finder");
  });
});

describe("userToFirestore", () => {
  it("writes both powers", () => {
    const written = userToFirestore({
      name: "Tobi",
      email: "tobi@kelele.test",
      role: "creative",
      isReviewer: true,
      isAdmin: false,
      initials: "TF",
      bookmarks: [],
    });
    expect(written).toEqual({
      name: "Tobi",
      email: "tobi@kelele.test",
      role: "creative",
      isReviewer: true,
      isAdmin: false,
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
