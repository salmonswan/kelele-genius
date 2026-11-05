import { describe, expect, it } from "vitest";
import { applicationToForm, contactToForm, creatorToApplyForm } from "./converters";
import { emptyImage } from "./schema";
import { creatorFromFirestore, toPublicCreator } from "@/types/creator";
import { EMPTY_APPLICATION } from "@/types/creator-application";
import { EMPTY_CONTACT } from "@/types/creator-contact";

const item = (n: number) => ({ id: `s${n}`, title: `T${n}`, coverImageUrl: `https://x/${n}.jpg` });

describe("creatorToApplyForm", () => {
  it("keeps the first three samples as hero images and moves the rest into the gallery", () => {
    const c = toPublicCreator(
      creatorFromFirestore("c1", {
        portfolio: [1, 2, 3, 4, 5].map(item),
        gallery: [{ id: "g0", imageUrl: "https://x/g.jpg" }],
      }),
    );
    const form = creatorToApplyForm(c);
    expect(form.heroImages.map((h) => h.uploadedUrl)).toEqual(["https://x/1.jpg", "https://x/2.jpg", "https://x/3.jpg"]);
    expect(form.gallery.map((g) => g.uploadedUrl)).toEqual(["https://x/4.jpg", "https://x/5.jpg", "https://x/g.jpg"]);
  });

  it("leaves empty hero slots for a profile with fewer than three pictures", () => {
    const form = creatorToApplyForm(toPublicCreator(creatorFromFirestore("c1", { portfolio: [item(1)] })));
    expect(form.heroImages).toHaveLength(3);
    expect(form.heroImages[2].uploadedUrl).toBeNull();
  });

  it("brings back projects and all saved videos", () => {
    const c = toPublicCreator(
      creatorFromFirestore("c1", {
        featuredVideoUrls: ["https://youtu.be/a", "https://vimeo.com/2"],
        projects: [{ id: "p", title: "Film", description: "On set.", videoUrls: [], imageUrls: ["https://x/p.jpg"] }],
      }),
    );
    const form = creatorToApplyForm(c);
    expect(form.videoUrls).toEqual(["https://youtu.be/a", "https://vimeo.com/2"]);
    expect(form.projects).toEqual([
      {
        title: "Film",
        description: "On set.",
        videoUrls: [""],
        // token is null: a picture already stored has nothing on its way up.
        images: [{ ...emptyImage(), uploadedUrl: "https://x/p.jpg" }],
      },
    ]);
  });
});

describe("applicationToForm", () => {
  it("fills the private answers and marks the AI gallery pictures, leaving terms unticked", () => {
    const base = creatorToApplyForm(
      toPublicCreator(creatorFromFirestore("c1", { gallery: [{ id: "a", imageUrl: "https://x/a.jpg" }, { id: "b", imageUrl: "https://x/b.jpg" }] })),
    );
    const form = applicationToForm(base, {
      ...EMPTY_APPLICATION,
      references: "Ref",
      heardAbout: "A friend",
      aiImageUrls: ["https://x/b.jpg"],
    });
    expect(form.references).toBe("Ref");
    expect(form.heardAbout).toBe("A friend");
    expect(form.gallery.map((g) => g.ai)).toEqual([false, true]);
    expect(form.termsAccepted).toBe(false);
  });

  it("keeps what the person typed while the answers were loading", () => {
    const base = { ...creatorToApplyForm(toPublicCreator(creatorFromFirestore("c1", {}))), comments: "typed" };
    const form = applicationToForm(base, { ...EMPTY_APPLICATION, comments: "saved", references: "Ref" });
    expect(form.comments).toBe("typed");
    expect(form.references).toBe("Ref");
  });
});

describe("contact details and the form", () => {
  const stored = creatorFromFirestore("abc", {
    name: "Brian Kizza",
    email: "brian@example.com",
    phone: "+256 700 000 000",
    website: "https://brian.example",
    externalLinks: [{ label: "Shop", url: "https://shop.example" }],
  });
  const contact = {
    ...EMPTY_CONTACT,
    email: "fresh@example.com",
    phone: "111",
    website: "https://fresh.example",
    portfolioOther: "https://other.example",
    externalLinks: [{ label: "New", url: "https://new.example" }],
  };

  it("does not fill the form's contact boxes from the creator record", () => {
    // They come from the private record. Reading a stale copy off a creator
    // document that has not been cleaned yet would overwrite the fresh one
    // on the next save.
    const form = creatorToApplyForm(stored);
    expect(form.email).toBe("");
    expect(form.phone).toBe("");
    expect(form.website).toBe("");
    expect(form.externalLinks).toEqual([]);
    expect(form.name).toBe("Brian Kizza");
  });

  it("fills them from the private record once it loads", () => {
    const form = contactToForm(creatorToApplyForm(stored), contact);
    expect(form.email).toBe("fresh@example.com");
    expect(form.phone).toBe("111");
    expect(form.website).toBe("https://fresh.example");
    expect(form.otherLink).toBe("https://other.example");
    expect(form.externalLinks).toEqual([{ label: "New", url: "https://new.example" }]);
  });

  it("keeps what the person typed while the record was loading", () => {
    const typed = {
      ...creatorToApplyForm(stored),
      phone: "999",
      externalLinks: [{ label: "Typed", url: "" }],
    };
    const form = contactToForm(typed, contact);
    expect(form.phone).toBe("999");
    expect(form.email).toBe("fresh@example.com");
    expect(form.externalLinks).toEqual([{ label: "Typed", url: "" }]);
  });
});
