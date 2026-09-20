import { emptyImage, HERO_COUNT, type ApplyForm, type ImageEntry } from "./schema";
import type { PublicCreator } from "@/types/creator";
import type { CreatorApplication } from "@/types/creator-application";

const saved = (url: string): ImageEntry => ({
  ...emptyImage(),
  uploadedUrl: url,
});

// The private answers are not part of the creator record, so the form starts
// with them empty and applicationToForm fills them in once they load.
export function creatorToApplyForm(c: PublicCreator): ApplyForm {
  const withImage = c.portfolio.filter((p) => p.coverImageUrl);
  // Profiles saved when people could add up to eight samples keep the first
  // three as hero images, and the rest move into the gallery.
  const heroImages = withImage.slice(0, HERO_COUNT).map((p) => saved(p.coverImageUrl));
  while (heroImages.length < HERO_COUNT) heroImages.push(emptyImage());
  const gallery = [
    ...withImage.slice(HERO_COUNT).map((p) => p.coverImageUrl),
    ...c.gallery.map((g) => g.imageUrl),
  ].map((url) => ({ ...saved(url), ai: false }));

  return {
    name: c.name,
    artistName: c.artistName ?? "",
    email: c.email,
    phone: c.phone,
    whatsapp: c.whatsapp,
    company: c.companyName,
    companyRole: c.companyRole,
    location: c.location,
    bio: c.bio,
    photoFile: null,
    photoUrl: c.profilePhotoUrl || null,
    photoToken: null,

    mainDiscipline: c.mainSkill.discipline || null,
    mainSpecifications: [...c.mainSkill.specifications],
    mainYears: c.mainSkill.yearsOfExperience,
    sideSkills: c.sideSkills.map((s) => ({
      discipline: s.discipline,
      specifications: [...s.specifications],
      years: s.yearsOfExperience,
    })),

    specialties: [...c.specialties],
    software: [...c.software],
    customSoftware: "",

    services: c.services,
    clients: [...c.clients],
    priceRange: c.priceRange,

    behance: c.behance,
    instagram: c.instagram,
    youtube: c.youtube,
    linkedin: c.linkedin,
    website: c.website,
    otherLink: c.portfolioOther,
    externalLinks: c.externalLinks.map((l) => ({
      label: l.label,
      url: l.url,
    })),

    heroImages,
    videoUrls: c.featuredVideoUrls.length ? [...c.featuredVideoUrls] : [""],
    gallery,
    projects: c.projects.map((p) => ({
      title: p.title,
      videoUrls: p.videoUrls.length ? [...p.videoUrls] : [""],
      images: p.imageUrls.map(saved),
    })),

    references: "",
    comments: "",
    certificates: "",
    heardAbout: "",
    termsAccepted: false,
  };
}

// Fills in the private answers once they have loaded. A box the person has
// already typed into while they loaded keeps what they typed. The terms box
// is left unticked: it is ticked again on every save.
export function applicationToForm(
  form: ApplyForm,
  a: CreatorApplication,
): ApplyForm {
  const ai = new Set(a.aiImageUrls);
  return {
    ...form,
    references: form.references || a.references,
    comments: form.comments || a.comments,
    certificates: form.certificates || a.certificates,
    heardAbout: form.heardAbout || a.heardAbout,
    gallery: form.gallery.map((g) => ({
      ...g,
      ai: g.uploadedUrl ? ai.has(g.uploadedUrl) : g.ai,
    })),
  };
}
