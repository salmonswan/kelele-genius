import { describe, expect, it } from "vitest";
import { creatorFromFirestore, creatorToFirestore, toPublicCreator } from "./creator";

// The price range was taken out on 2026-11-05. Older records still hold one,
// and the creator document is readable by anyone, so nothing may carry it
// forward: not the read, not the save, not the public copy.
const OLD = { name: "Brian Kizza", bio: "3D artist", priceRange: "premium" };

describe("price range", () => {
  it("is not read from an older record", () => {
    expect(creatorFromFirestore("abc", OLD)).not.toHaveProperty("priceRange");
  });

  it("is not written when a record is saved", () => {
    const written = creatorToFirestore(creatorFromFirestore("abc", OLD));
    expect(written).not.toHaveProperty("priceRange");
    expect(JSON.stringify(written)).not.toContain("premium");
  });

  it("is not in the public copy of a profile", () => {
    const pub = toPublicCreator(creatorFromFirestore("abc", OLD));
    expect(JSON.stringify(pub)).not.toContain("premium");
  });
});
