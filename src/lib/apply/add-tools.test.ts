import { describe, expect, it } from "vitest";
import { addTools } from "./schema";

const listed = ["Adobe Photoshop", "Figma"];

describe("addTools", () => {
  it("adds each comma separated tool on its own", () => {
    expect(addTools([], "Canva, CapCut ,Procreate", listed)).toEqual(["Canva", "CapCut", "Procreate"]);
  });

  it("skips empty pieces", () => {
    expect(addTools([], " , Canva,, ", listed)).toEqual(["Canva"]);
  });

  it("uses the listed name when a listed tool is typed in other capitals", () => {
    expect(addTools([], "adobe photoshop", listed)).toEqual(["Adobe Photoshop"]);
  });

  it("never adds a tool twice, whatever the capitals", () => {
    expect(addTools(["Canva", "Figma"], "canva, FIGMA, Canva, CapCut, capcut", listed)).toEqual([
      "Canva",
      "Figma",
      "CapCut",
    ]);
  });

  it("leaves the list alone for empty text", () => {
    const before = ["Canva"];
    expect(addTools(before, "   ", listed)).toBe(before);
  });
});
