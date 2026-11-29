import { describe, expect, it } from "vitest";
import { emptyForm, type ApplyForm, type ImageEntry } from "./schema";
import { buildCreatorDraft } from "./build-draft";

const img = (uploadedUrl: string | null): ImageEntry => ({
  file: null,
  uploadedUrl,
  fileName: uploadedUrl ? "a.jpg" : null,
  token: null,
});
const none = img(null);
const urlOf = (e: ImageEntry) => e.uploadedUrl ?? "";

function form(patch: Partial<ApplyForm>): ApplyForm {
  return { ...emptyForm, ...patch };
}

describe("buildCreatorDraft", () => {
  it("carries the person's details across, trimmed", () => {
    const { creatorData } = buildCreatorDraft(
      form({
        name: "  Amina Nakato ",
        company: " Studio A ",
        bio: " I draw. ",
        location: " Kampala ",
        email: " a@kelele.test ",
        mainDiscipline: "Illustrator",
        mainSpecifications: ["Comics"],
        mainYears: 6,
      }),
      urlOf,
      "https://x/photo.jpg",
    );
    expect(creatorData.name).toBe("Amina Nakato");
    expect(creatorData.initials).toBe("AN");
    expect(creatorData.companyName).toBe("Studio A");
    expect(creatorData.bio).toBe("I draw.");
    expect(creatorData.location).toBe("Kampala");
    expect(creatorData.email).toBe("a@kelele.test");
    expect(creatorData.profilePhotoUrl).toBe("https://x/photo.jpg");
    expect(creatorData.mainSkill).toEqual({
      discipline: "Illustrator",
      specifications: ["Comics"],
      yearsOfExperience: 6,
    });
    expect(creatorData.primarySkill).toBe("Illustrator");
    expect(creatorData.skills).toEqual(["Illustrator"]);
  });

  it("writes no reviewer fields with content", () => {
    const { creatorData } = buildCreatorDraft(form({}), urlOf, "");
    expect(creatorData.reviewNotes).toBe("");
    expect(creatorData.reviewedBy).toBe("");
    expect(creatorData.reviewedAt).toBe("");
    expect(creatorData.reapplyAfter).toBe("");
  });

  it("turns hero pictures into portfolio items and skips empty slots", () => {
    const { creatorData } = buildCreatorDraft(
      form({ mainDiscipline: "Photographer", heroImages: [img("https://x/1.jpg"), none, img("https://x/2.jpg")] }),
      urlOf,
      "",
    );
    expect(creatorData.portfolio.map((p) => [p.id, p.coverImageUrl, p.skill])).toEqual([
      ["hero_0", "https://x/1.jpg", "Photographer"],
      ["hero_1", "https://x/2.jpg", "Photographer"],
    ]);
  });

  it("keeps gallery pictures and lists the ones marked as made with AI", () => {
    const { creatorData, answers } = buildCreatorDraft(
      form({
        gallery: [
          { ...img("https://x/g1.jpg"), ai: false },
          { ...img("https://x/g2.jpg"), ai: true },
          { ...none, ai: true },
        ],
      }),
      urlOf,
      "",
    );
    expect(creatorData.gallery).toEqual([
      { id: "gallery_0", imageUrl: "https://x/g1.jpg" },
      { id: "gallery_1", imageUrl: "https://x/g2.jpg" },
    ]);
    expect(answers.aiImageUrls).toEqual(["https://x/g2.jpg"]);
  });

  it("keeps a project that has content and drops an empty one", () => {
    const { creatorData } = buildCreatorDraft(
      form({
        projects: [
          { title: " Wedding ", description: "", videoUrls: [" https://v/1 ", ""], images: [img("https://x/p1.jpg"), none] },
          { title: "  ", description: "", videoUrls: [""], images: [none] },
        ],
      }),
      urlOf,
      "",
    );
    expect(creatorData.projects).toEqual([
      { id: "project_0", title: "Wedding", description: "", videoUrls: ["https://v/1"], imageUrls: ["https://x/p1.jpg"] },
    ]);
  });

  it("saves a project's description, trimmed, and keeps a project that has only a description", () => {
    const { creatorData } = buildCreatorDraft(
      form({
        projects: [{ title: "", description: "  Shot for MTN, three days in Jinja.  ", videoUrls: [""], images: [] }],
      }),
      urlOf,
      "",
    );
    expect(creatorData.projects[0].description).toBe("Shot for MTN, three days in Jinja.");
  });

  it("drops side skills with no discipline, blank clients and half-filled links", () => {
    const { creatorData } = buildCreatorDraft(
      form({
        mainDiscipline: "Writer",
        sideSkills: [
          { discipline: "Director", specifications: ["Film"], years: 3 },
          { discipline: null, specifications: [], years: 0 },
        ],
        clients: [" MTN ", " ", ""],
        externalLinks: [
          { label: " Shop ", url: " https://shop.test " },
          { label: "No address", url: " " },
        ],
        videoUrls: [" https://v/a ", ""],
      }),
      urlOf,
      "",
    );
    expect(creatorData.sideSkills).toEqual([
      { discipline: "Director", specifications: ["Film"], yearsOfExperience: 3 },
    ]);
    expect(creatorData.skills).toEqual(["Writer", "Director"]);
    expect(creatorData.clients).toEqual(["MTN"]);
    expect(creatorData.externalLinks).toEqual([{ label: "Shop", url: "https://shop.test" }]);
    expect(creatorData.featuredVideoUrls).toEqual(["https://v/a"]);
  });

  it("carries the private answers, trimmed", () => {
    const { answers } = buildCreatorDraft(
      form({ references: " R ", comments: " C ", certificates: " Cert ", heardAbout: " A friend " }),
      urlOf,
      "",
    );
    expect(answers).toEqual({
      references: "R",
      comments: "C",
      certificates: "Cert",
      heardAbout: "A friend",
      aiImageUrls: [],
    });
  });

  it("asks the caller for each picture's address", () => {
    // Still on its way up: the file is in the browser and has no address yet.
    const pending: ImageEntry = { file: new Blob(["x"]), uploadedUrl: null, fileName: "late.jpg", token: "u9" };
    const { creatorData } = buildCreatorDraft(
      form({ heroImages: [pending] }),
      (e) => (e.token === "u9" ? "https://x/late.jpg" : ""),
      "",
    );
    expect(creatorData.portfolio[0]?.coverImageUrl).toBe("https://x/late.jpg");
  });

  it("saves a link typed without https:// with it, and leaves a handle alone", () => {
    const { contact, creatorData } = buildCreatorDraft(
      form({
        website: " solomon.ug ",
        youtube: "https://www.youtube.com/@solomon",
        behance: "www.behance.net/solomon",
        linkedin: "linkedin.com/in/solomon",
        instagram: "solomon.shoots",
        videoUrls: ["youtu.be/abc"],
      }),
      urlOf,
      "",
    );
    expect(contact.website).toBe("https://solomon.ug");
    expect(contact.youtube).toBe("https://www.youtube.com/@solomon");
    expect(contact.behance).toBe("https://www.behance.net/solomon");
    expect(contact.linkedin).toBe("https://linkedin.com/in/solomon");
    expect(contact.instagram).toBe("solomon.shoots");
    expect(creatorData.featuredVideoUrls).toEqual(["https://youtu.be/abc"]);
  });

  it("saves an instagram.com address typed without https:// with it", () => {
    const { contact } = buildCreatorDraft(form({ instagram: "www.instagram.com/solomon" }), urlOf, "");
    expect(contact.instagram).toBe("https://www.instagram.com/solomon");
  });
});
