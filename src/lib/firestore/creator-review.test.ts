import { describe, expect, it } from "vitest";
import { reviewFromCreator } from "./creator-review";

describe("reviewFromCreator", () => {
  it("lifts the four reviewer fields off a creator", () => {
    const creator = {
      reviewNotes: "Portfolio needs more variety.",
      reviewedBy: "Tobi",
      reviewedAt: "2026-08-01",
      reapplyAfter: "2026-11-01",
      name: "ignored",
    };
    expect(reviewFromCreator(creator)).toEqual({
      reviewNotes: "Portfolio needs more variety.",
      reviewedBy: "Tobi",
      reviewedAt: "2026-08-01",
      reapplyAfter: "2026-11-01",
    });
  });

  it("returns empty strings when the fields are absent", () => {
    expect(reviewFromCreator({})).toEqual({
      reviewNotes: "",
      reviewedBy: "",
      reviewedAt: "",
      reapplyAfter: "",
    });
  });
});
