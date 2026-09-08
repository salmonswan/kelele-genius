import type { ApplyForm } from "./schema";
import type { PublicCreator } from "@/types/creator";

export function creatorToApplyForm(c: PublicCreator): ApplyForm {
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

    mainDiscipline: c.mainSkill.discipline || null,
    mainSpecification: c.mainSkill.specification ?? null,
    mainYears: c.mainSkill.yearsOfExperience,
    sideSkills: c.sideSkills.map((s) => ({
      discipline: s.discipline,
      specification: s.specification ?? null,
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
    featuredVideo: c.featuredVideoUrls[0] ?? "",
    externalLinks: c.externalLinks.map((l) => ({
      label: l.label,
      url: l.url,
    })),

    samples: ensureMinThree(
      c.portfolio.map((p) => ({
        title: p.title,
        skill: p.skill || null,
        file: null as File | null,
        uploadedUrl: p.coverImageUrl || null,
        fileName: null as string | null,
      })),
    ),
  };
}

function ensureMinThree<
  T extends {
    title: string;
    skill: string | null;
    file: File | null;
    uploadedUrl: string | null;
    fileName: string | null;
  },
>(list: T[]): T[] {
  const padded = [...list];
  while (padded.length < 3) {
    padded.push({
      title: "",
      skill: null,
      file: null,
      uploadedUrl: null,
      fileName: null,
    } as T);
  }
  return padded;
}
