import { describe, expect, it } from "vitest";
import { EXPERIENCE_BANDS, experienceBand, experienceToLevel } from "./creator";

describe("experience bands", () => {
  it("offers four choices", () => {
    expect(EXPERIENCE_BANDS.map((b) => b.label)).toEqual(["<3", "3+", "6+", "10+"]);
  });

  it("puts any saved number in its band, including older free numbers", () => {
    expect([1, 2, 3, 4, 5, 6, 9, 10, 25].map((y) => experienceBand(y).label)).toEqual(
      ["<3", "<3", "3+", "3+", "3+", "6+", "6+", "10+", "10+"],
    );
  });

  it("stores a number that lands back in the same band", () => {
    for (const b of EXPERIENCE_BANDS) expect(experienceBand(b.years)).toBe(b);
  });

  it("keeps the levels the directory filters on", () => {
    expect(EXPERIENCE_BANDS.map((b) => experienceToLevel(b.years))).toEqual([1, 2, 3, 3]);
  });
});
