import { describe, expect, it } from "vitest";
import { creatorFromFirestore, toPublicCreator } from "./creator";

describe("toPublicCreator", () => {
  it("drops every reviewer field", () => {
    const creator = creatorFromFirestore("abc", {
      name: "Brian Kizza",
      reviewNotes: "Portfolio needs more variety.",
      reviewedBy: "Tobi",
      reviewedAt: "2026-08-01",
      reapplyAfter: "2026-11-01",
    });
    const pub = toPublicCreator(creator);
    const serialised = JSON.stringify(pub);

    // Object.keys catches keys present but set to undefined, which
    // JSON.stringify would also omit. This guards against an implementation
    // that sets reviewerFields to undefined instead of deleting them.
    const reviewerFields = [
      "reviewNotes",
      "reviewedBy",
      "reviewedAt",
      "reapplyAfter",
    ];
    for (const field of reviewerFields) {
      expect(Object.keys(pub)).not.toContain(field);
    }

    // JSON.stringify check catches if reviewer values actually leak into
    // the output, including the reviewer's note text.
    const serialised_check = JSON.stringify(pub);
    for (const field of reviewerFields) {
      expect(serialised_check).not.toContain(field);
    }
    expect(serialised_check).not.toContain("Portfolio needs more variety");
  });

  it("deletes reviewer fields instead of setting them to undefined", () => {
    // Demonstrate that Object.keys and JSON.stringify handle undefined
    // differently: Object.keys lists undefined-valued keys, JSON.stringify
    // omits them. This test proves toPublicCreator actually deletes the keys
    // rather than just setting them to undefined.
    const testObj = { name: "Test", reviewNotes: undefined };
    expect(Object.keys(testObj)).toContain("reviewNotes");

    const creator = creatorFromFirestore("xyz", {
      name: "Alice",
      reviewNotes: "Some feedback",
    });
    const pub = toPublicCreator(creator);
    expect(Object.keys(pub)).not.toContain("reviewNotes");
  });

  it("keeps the fields the profile page renders", () => {
    const creator = creatorFromFirestore("abc", {
      name: "Brian Kizza",
      email: "brian@example.com",
      phone: "+256 700 000 000",
      bio: "3D artist",
    });
    const pub = toPublicCreator(creator);
    expect(pub.name).toBe("Brian Kizza");
    expect(pub.bio).toBe("3D artist");
    // Contact details are for members only and never cross into a page.
    // creator-contact.test.ts holds the full list.
    expect(pub.email).toBe("");
    expect(pub.phone).toBe("");
  });
});
