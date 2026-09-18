import { describe, expect, it } from "vitest";
import {
  disciplineSpecifications,
  normalizeDiscipline,
  normalizeSpecification,
  skillsList,
} from "./constants";

describe("discipline list", () => {
  it("has the 16 disciplines in the agreed order", () => {
    expect(skillsList).toEqual([
      "Photographer", "Cinematographer", "Video Editor", "2D Animator", "3D Artist",
      "Motion Designer", "Graphic Designer", "Illustrator", "Set Designer", "Audio Producer",
      "Director", "Film Producer", "Writer", "AI Visual Creator", "Content Creator", "Actor",
    ]);
  });

  it("gives 3D Artist six specialisations, ending with Game Development", () => {
    expect(disciplineSpecifications["3D Artist"]).toEqual([
      "Modelling", "Rigging", "Architecture", "Animation", "Products", "Game Development",
    ]);
  });
});

describe("renaming saved names", () => {
  it("renames AI Specialist and leaves others alone", () => {
    expect(normalizeDiscipline("AI Specialist")).toBe("AI Visual Creator");
    expect(normalizeDiscipline("Photographer")).toBe("Photographer");
    expect(normalizeDiscipline("Scenography")).toBe("Scenography");
  });

  it("turns every old 'for ...' specification into a listed name", () => {
    const old: Record<string, string[]> = {
      Photographer: ["for event", "for nature", "for studio"],
      Cinematographer: ["for Documentary"],
      "3D Artist": ["for Modelling", "for Rigging", "for Architecture", "for Animation", "for Products"],
      "Motion Designer": ["for Animation", "for VFX", "for Live-Events"],
      "Graphic Designer": ["for Branding", "for Print", "for online"],
      Illustrator: ["for Character Design", "for Storyboarding", "for Concept Art", "for Comics"],
      "Audio Producer": ["for Composing", "for Sounddesign"],
      Director: ["for Film", "for Animation", "for Documentary"],
      "Film Producer": ["for Animation", "for Events"],
      Writer: ["for Screen", "for Comics"],
    };
    for (const [discipline, specs] of Object.entries(old)) {
      for (const s of specs) {
        expect(disciplineSpecifications[discipline]).toContain(normalizeSpecification(s));
      }
    }
    expect(normalizeSpecification("for event")).toBe("Events");
  });

  it("leaves a current name alone", () => {
    expect(normalizeSpecification("Studio")).toBe("Studio");
  });
});
