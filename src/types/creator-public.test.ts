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
    for (const field of [
      "reviewNotes",
      "reviewedBy",
      "reviewedAt",
      "reapplyAfter",
    ]) {
      expect(serialised).not.toContain(field);
    }
    expect(serialised).not.toContain("Portfolio needs more variety");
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
    expect(pub.email).toBe("brian@example.com");
    expect(pub.phone).toBe("+256 700 000 000");
  });
});
