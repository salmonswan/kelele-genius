import { describe, expect, it } from "vitest";
import {
  canProceed,
  EMAIL_MESSAGE,
  emptyForm,
  emptyImage,
  INSTAGRAM_MESSAGE,
  isEmail,
  LINK_MESSAGE,
  stepProblems,
  type ApplyForm,
} from "./schema";

const fields = (step: number, form: ApplyForm) =>
  stepProblems(step, form).map((p) => p.field);

describe("stepProblems", () => {
  it("names every empty required field on the About step, in page order", () => {
    expect(fields(0, emptyForm)).toEqual(["name", "bio", "location", "email", "phone"]);
  });

  it("starts with no district chosen", () => {
    expect(emptyForm.location).toBe("");
  });

  it("accepts a district from the list", () => {
    const form = { ...emptyForm, name: "A", email: "a@b.co", phone: "1", location: "Gulu", bio: "x" };
    expect(fields(0, form)).toEqual([]);
  });

  it("refuses an email address that is not one", () => {
    for (const email of ["amina", "amina@", "amina@gmail", "0772 123456", "a b@c.co"]) {
      const form = { ...emptyForm, name: "A", email, phone: "1", location: "Gulu", bio: "x" };
      expect(stepProblems(0, form), email).toEqual([{ field: "email", message: EMAIL_MESSAGE }]);
    }
  });

  it("accepts ordinary email addresses, spaces around them included", () => {
    for (const email of ["a@b.co", "amina.nakato+kelele@gmail.com", " amina@studio.co.ug "]) {
      expect(isEmail(email), email).toBe(true);
    }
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

  it("asks an older profile with a dropped discipline to pick from the list", () => {
    const form = { ...emptyForm, mainDiscipline: "Scenography", mainYears: 3 };
    expect(stepProblems(1, form)).toEqual([
      { field: "mainDiscipline", message: "Choose a discipline from the list." },
    ]);
  });

  it("needs years for a second skill only once it has a discipline", () => {
    const side = (discipline: string | null, years: number) => ({ discipline, specifications: [], years });
    const base = { ...emptyForm, mainDiscipline: "Photographer", mainYears: 3 };
    expect(fields(1, { ...base, sideSkills: [side(null, 0)] })).toEqual([]);
    expect(fields(1, { ...base, sideSkills: [side("Writer", 0)] })).toEqual(["side-0-years"]);
    expect(fields(1, { ...base, sideSkills: [side("Writer", 6)] })).toEqual([]);
  });

  it("asks an older profile with four skills to clear one", () => {
    const side = (discipline: string) => ({ discipline, specifications: [], years: 3 });
    const form = {
      ...emptyForm,
      mainDiscipline: "Photographer",
      mainYears: 3,
      sideSkills: [side("Writer"), side("Director"), side("Actor")],
    };
    expect(stepProblems(1, form)).toEqual([
      { field: "side-2-discipline", message: "You can show up to three skills. Clear this one." },
    ]);
  });

  it("allows up to five industries", () => {
    const specialties = ["art", "fashion", "gaming", "comic", "editorial"] as const;
    expect(stepProblems(2, { ...emptyForm, specialties: [...specialties] })).toEqual([]);
  });

  it("asks an older profile with more than five industries to remove some", () => {
    const specialties = ["art", "fashion", "gaming", "comic", "editorial", "filmTv", "documentary"] as const;
    expect(stepProblems(2, { ...emptyForm, specialties: [...specialties] })).toEqual([
      { field: "specialties", message: "You can pick up to 5 industries. You have 7, so remove 2." },
    ]);
  });

  it("allows up to ten tools", () => {
    const software = Array.from({ length: 10 }, (_, i) => `Tool ${i}`);
    expect(stepProblems(2, { ...emptyForm, software })).toEqual([]);
  });

  it("asks an older profile with more than ten tools to remove some", () => {
    const software = Array.from({ length: 12 }, (_, i) => `Tool ${i}`);
    expect(stepProblems(2, { ...emptyForm, software })).toEqual([
      { field: "software", message: "You can pick up to 10 tools. You have 12, so remove 2." },
    ]);
  });

  it("counts tools still typed in the other-tools box", () => {
    const software = Array.from({ length: 9 }, (_, i) => `Tool ${i}`);
    expect(fields(2, { ...emptyForm, software, customSoftware: "Krita" })).toEqual([]);
    expect(fields(2, { ...emptyForm, software, customSoftware: "Krita, Figma" })).toEqual(["software"]);
    // A typed tool already picked is not counted twice.
    expect(fields(2, { ...emptyForm, software, customSoftware: "Krita, tool 0" })).toEqual([]);
  });

  it("allows services of exactly 500 characters", () => {
    expect(stepProblems(3, { ...emptyForm, services: "x".repeat(500) })).toEqual([]);
  });

  it("refuses longer services saved before the limit", () => {
    expect(stepProblems(3, { ...emptyForm, services: "x".repeat(530) })).toEqual([
      { field: "services", message: "Keep it to 500 characters. It has 530 now." },
    ]);
  });

  const img = (url: string | null) => ({ ...emptyImage(), uploadedUrl: url });
  const uploads = {
    ...emptyForm,
    photoUrl: "https://example.com/me.jpg",
    heroImages: [img("https://example.com/1.jpg"), img("https://example.com/2.jpg"), img("https://example.com/3.jpg")],
  };

  it("passes the Uploads step with a picture and three hero images", () => {
    expect(stepProblems(5, uploads)).toEqual([]);
  });

  it("asks for the profile picture and all three hero images, in page order", () => {
    const form = { ...uploads, photoUrl: null, heroImages: [img("https://example.com/1.jpg"), img(null), img(null)] };
    expect(stepProblems(5, form)).toEqual([
      { field: "photo", message: "Add a profile picture." },
      { field: "heroImages", message: "Add all three hero images. You have 1 so far." },
    ]);
  });

  it("refuses a video link that is not an address, and allows an empty box", () => {
    const form = { ...uploads, videoUrls: ["my showreel", "", "https://youtu.be/abc", "youtube.com/watch?v=x"] };
    expect(stepProblems(5, form)).toEqual([
      { field: "video-0", message: "Paste the full link, starting with https://" },
    ]);
  });

  it("asks a project with content for a title, and ignores an untouched project", () => {
    const touched = { title: "", description: "", videoUrls: ["https://vimeo.com/1"], images: [] };
    const untouched = { title: "", description: "", videoUrls: [""], images: [] };
    expect(fields(5, { ...uploads, projects: [untouched, touched] })).toEqual(["project-1-title"]);
  });

  it("refuses a project description over 300 characters, and takes one of exactly 300", () => {
    const p = (description: string) => ({ title: "Campaign", description, videoUrls: [""], images: [] });
    expect(fields(5, { ...uploads, projects: [p("x".repeat(301))] })).toEqual(["project-0-description"]);
    expect(fields(5, { ...uploads, projects: [p("x".repeat(300))] })).toEqual([]);
  });

  it("checks project video links", () => {
    const p = { title: "Campaign", description: "", videoUrls: ["not a link"], images: [] };
    expect(fields(5, { ...uploads, projects: [p] })).toEqual(["project-0-video-0"]);
  });

  it("needs the terms box ticked on the Review step", () => {
    expect(stepProblems(6, emptyForm)).toEqual([
      { field: "terms", message: "Tick the box to confirm your details and accept the Terms and Conditions." },
    ]);
    expect(stepProblems(6, { ...emptyForm, termsAccepted: true })).toEqual([]);
  });

  it("has no problems on steps without required fields", () => {
    for (const step of [2, 3, 4]) expect(stepProblems(step, emptyForm)).toEqual([]);
  });

  describe("the Links step", () => {
    it("refuses anything that is not a full link", () => {
      const form: ApplyForm = {
        ...emptyForm,
        website: "my site",
        youtube: "youtube @me",
        behance: "behance",
        linkedin: "linked in",
        otherLink: "vimeo",
      };
      expect(fields(4, form)).toEqual(["website", "youtube", "behance", "linkedin", "otherLink"]);
      expect(stepProblems(4, form)[0].message).toBe(LINK_MESSAGE);
    });

    it("takes a full link in every box", () => {
      expect(
        fields(4, {
          ...emptyForm,
          website: "https://solomon.ug",
          youtube: "https://youtube.com/@solomon",
          behance: "https://behance.net/solomon",
          linkedin: "https://linkedin.com/in/solomon",
          otherLink: "https://vimeo.com/solomon",
        }),
      ).toEqual([]);
    });

    it("takes an address typed without https://, with or without www", () => {
      expect(
        fields(4, {
          ...emptyForm,
          website: "solomon.ug",
          youtube: "www.youtube.com/@solomon",
          behance: "behance.net/solomon",
          linkedin: "www.linkedin.com/in/solomon",
          otherLink: "vimeo.com/solomon",
          instagram: "www.instagram.com/solomon",
          externalLinks: [{ label: "Rate card", url: "a.ug/r.pdf" }],
        }),
      ).toEqual([]);
    });

    it("takes an Instagram handle or a link, but not a sentence", () => {
      for (const instagram of ["@solomon.shoots", "solomon_shoots", "solomon.shoots", "https://instagram.com/solomon", "instagram.com/solomon"]) {
        expect(fields(4, { ...emptyForm, instagram }), instagram).toEqual([]);
      }
      expect(fields(4, { ...emptyForm, instagram: "find me on insta" })).toEqual(["instagram"]);
      expect(stepProblems(4, { ...emptyForm, instagram: "find me on insta" })[0].message).toBe(
        INSTAGRAM_MESSAGE,
      );
    });

    it("asks a resource for both a name and a link", () => {
      expect(fields(4, { ...emptyForm, externalLinks: [{ label: "", url: "rate card" }] })).toEqual([
        "external-0-label",
        "external-0-url",
      ]);
      expect(
        fields(4, { ...emptyForm, externalLinks: [{ label: "Rate card", url: "https://a.ug/r.pdf" }] }),
      ).toEqual([]);
    });

    it("leaves a resource row that is still empty alone", () => {
      expect(fields(4, { ...emptyForm, externalLinks: [{ label: "", url: "" }] })).toEqual([]);
    });
  });

  it("agrees with canProceed on every step", () => {
    for (let step = 0; step < 7; step++) {
      expect(canProceed(step, emptyForm)).toBe(stepProblems(step, emptyForm).length === 0);
    }
  });
});
