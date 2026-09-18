import { describe, expect, it } from "vitest";
import { canProceed, emptyForm, stepProblems, type ApplyForm } from "./schema";

const sample = (title: string, withImage: boolean) => ({
  title,
  skill: null,
  file: null,
  uploadedUrl: withImage ? "https://example.com/a.jpg" : null,
  fileName: null,
});

const fields = (step: number, form: ApplyForm) =>
  stepProblems(step, form).map((p) => p.field);

describe("stepProblems", () => {
  it("names every empty required field on the About step, in page order", () => {
    expect(fields(0, emptyForm)).toEqual(["name", "email", "phone", "location", "bio"]);
  });

  it("starts with no district chosen", () => {
    expect(emptyForm.location).toBe("");
  });

  it("accepts a district from the list", () => {
    const form = { ...emptyForm, name: "A", email: "a@b.co", phone: "1", location: "Gulu", bio: "x" };
    expect(fields(0, form)).toEqual([]);
  });

  it("asks an older profile to pick a district from the list", () => {
    const form = { ...emptyForm, name: "A", email: "a@b.co", phone: "1", location: "Ntinda", bio: "x" };
    const [p] = stepProblems(0, form);
    expect(p).toEqual({ field: "location", message: "Choose your district from the list." });
  });

  it("asks for a creator statement when it is empty", () => {
    const form = { ...emptyForm, name: "A", email: "a@b.co", phone: "1", location: "Gulu", bio: " " };
    expect(stepProblems(0, form)).toEqual([
      { field: "bio", message: "Write your creator statement." },
    ]);
  });

  it("allows a creator statement of exactly 500 characters", () => {
    const form = { ...emptyForm, name: "A", email: "a@b.co", phone: "1", location: "Gulu", bio: "x".repeat(500) };
    expect(stepProblems(0, form)).toEqual([]);
  });

  it("refuses a longer creator statement saved before the limit", () => {
    const form = { ...emptyForm, name: "A", email: "a@b.co", phone: "1", location: "Gulu", bio: "x".repeat(612) };
    expect(stepProblems(0, form)).toEqual([
      { field: "bio", message: "Keep it to 500 characters. It has 612 now." },
    ]);
  });

  it("treats spaces as empty", () => {
    const form = { ...emptyForm, name: "  ", email: "a@b.co", phone: "1", location: "Kampala", bio: "x" };
    expect(fields(0, form)).toEqual(["name"]);
  });

  it("asks for a main discipline and years of experience on the Skills step", () => {
    expect(fields(1, emptyForm)).toEqual(["mainDiscipline", "mainYears"]);
    expect(fields(1, { ...emptyForm, mainDiscipline: "Photographer" })).toEqual(["mainYears"]);
    expect(fields(1, { ...emptyForm, mainDiscipline: "Photographer", mainYears: 3 })).toEqual([]);
  });

  it("says how many complete samples there are so far", () => {
    const form = {
      ...emptyForm,
      samples: [sample("One", true), sample("Two", false), sample("", true)],
    };
    const [p] = stepProblems(5, form);
    expect(p.field).toBe("samples");
    expect(p.message).toContain("You have 1 so far");
  });

  it("passes the Samples step with 3 complete samples", () => {
    const form = {
      ...emptyForm,
      samples: [sample("One", true), sample("Two", true), sample("Three", true)],
    };
    expect(stepProblems(5, form)).toEqual([]);
  });

  it("has no problems on steps without required fields", () => {
    for (const step of [2, 3, 4, 6]) expect(stepProblems(step, emptyForm)).toEqual([]);
  });

  it("agrees with canProceed on every step", () => {
    for (let step = 0; step < 7; step++) {
      expect(canProceed(step, emptyForm)).toBe(stepProblems(step, emptyForm).length === 0);
    }
  });
});
