import { describe, expect, it } from "vitest";
import { creatorFromFirestore, type PublicCreator } from "@/types/creator";
import { creatorToApplyForm } from "./converters";

// A saved description must come back into the edit form, or the next save
// would quietly wipe it.
describe("project description", () => {
  it("is read from the stored record and loaded into the edit form", () => {
    const c = creatorFromFirestore("c1", {
      name: "A",
      projects: [{ id: "project_0", title: "Wedding", description: "Two days.", videoUrls: [], imageUrls: [] }],
    }) as PublicCreator;
    expect(c.projects[0].description).toBe("Two days.");
    expect(creatorToApplyForm(c).projects[0].description).toBe("Two days.");
  });

  it("is empty, not missing, on a project saved before the field existed", () => {
    const c = creatorFromFirestore("c1", {
      name: "A",
      projects: [{ id: "project_0", title: "Old", videoUrls: [], imageUrls: [] }],
    }) as PublicCreator;
    expect(c.projects[0].description).toBe("");
    expect(creatorToApplyForm(c).projects[0].description).toBe("");
  });
});
