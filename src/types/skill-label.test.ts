import { describe, expect, it } from "vitest";
import { skillLabel } from "./creator";

describe("skillLabel", () => {
  it("reads like the Notion example", () => {
    expect(skillLabel("3D Artist", ["Products"])).toBe("3D Artist for Products");
  });

  it("joins two specialisations with &", () => {
    expect(skillLabel("Photographer", ["Studio", "Events"])).toBe("Photographer for Studio & Events");
  });

  it("shows the discipline alone when there is no specialisation", () => {
    expect(skillLabel("Video Editor", [])).toBe("Video Editor");
    expect(skillLabel("Video Editor", [" "])).toBe("Video Editor");
  });
});
