import { describe, expect, it } from "vitest";
import { isPubliclyListed } from "./creator";

describe("isPubliclyListed", () => {
  it("is true only for a public record with a verified status", () => {
    expect(isPubliclyListed({ isPublic: true, status: "verified" })).toBe(true);
    expect(isPubliclyListed({ isPublic: true, status: "verifiedEmerging" })).toBe(true);
  });

  it("is false for a pending, not yet or rejected record, even if marked public", () => {
    for (const status of ["pending", "notYet", "rejected"] as const) {
      expect(isPubliclyListed({ isPublic: true, status })).toBe(false);
    }
  });

  it("is false for a verified record that is hidden", () => {
    expect(isPubliclyListed({ isPublic: false, status: "verified" })).toBe(false);
  });
});
