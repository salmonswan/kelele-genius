import { describe, expect, it } from "vitest";
import { specialtyLabels } from "@/lib/constants";
import { creatorFromFirestore, type Specialty } from "./creator";

describe("industries", () => {
  it("keeps every industry on the form when a profile is loaded", () => {
    const all = Object.keys(specialtyLabels) as Specialty[];
    expect(all).toContain("ngoCommunication");
    expect(creatorFromFirestore("x", { specialties: all }).specialties).toEqual(all);
  });

  it("drops an industry that is not on the list", () => {
    expect(
      creatorFromFirestore("x", { specialties: ["ngoCommunication", "pottery"] }).specialties,
    ).toEqual(["ngoCommunication"]);
  });
});
