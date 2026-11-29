import { buildInitials } from "@/types/user";
import {
  experienceToLevel,
  type CreatorDraft,
  type CreatorProject,
  type ExternalLink,
  type GalleryImage,
  type PortfolioItem,
  type SkillEntry,
} from "@/types/creator";
import type { CreatorApplication } from "@/types/creator-application";
import { contactFromCreator, type CreatorContact } from "@/types/creator-contact";
import {
  addLinkSchemes,
  hasImage,
  projectHasContent,
  SAMPLE_GRADIENT_COLORS,
  type ApplyForm,
  type ImageEntry,
} from "./schema";

// What the form sends for the private answers. The terms time is stamped by
// the server when the record is saved.
type Answers = Omit<CreatorApplication, "termsAcceptedAt">;

/**
 * Turns the application form into the creator record and the private
 * answers. Pure on purpose: Submit and the profile preview both use it, so
 * what a person previews is built the same way as what gets saved.
 *
 * The caller says where each picture lives, because only it knows. Submit
 * waits for uploads still in the air and passes their final addresses. The
 * preview passes whatever can be shown right now.
 */
export function buildCreatorDraft(
  raw: ApplyForm,
  urlOf: (entry: ImageEntry) => string,
  photoUrl: string,
): { creatorData: CreatorDraft; answers: Answers; contact: CreatorContact } {
  // A link typed without https:// is saved with it, whichever way the
  // person reached Submit.
  const form = addLinkSchemes(raw);
  const portfolio: PortfolioItem[] = form.heroImages.filter(hasImage).map((h, i) => ({
    id: `hero_${i}`,
    title: "",
    skill: form.mainDiscipline ?? "",
    url: "",
    coverImageUrl: urlOf(h),
    videoUrl: null,
    coverColors: SAMPLE_GRADIENT_COLORS[i % SAMPLE_GRADIENT_COLORS.length],
  }));

  const gallery: GalleryImage[] = [];
  const aiImageUrls: string[] = [];
  for (const g of form.gallery.filter(hasImage)) {
    const imageUrl = urlOf(g);
    gallery.push({ id: `gallery_${gallery.length}`, imageUrl });
    if (g.ai) aiImageUrls.push(imageUrl);
  }

  const projects: CreatorProject[] = form.projects.filter(projectHasContent).map((p, i) => ({
    id: `project_${i}`,
    title: p.title.trim(),
    description: p.description.trim(),
    videoUrls: p.videoUrls.map((u) => u.trim()).filter(Boolean),
    imageUrls: p.images.filter(hasImage).map(urlOf),
  }));

  const answers: Answers = {
    references: form.references.trim(),
    comments: form.comments.trim(),
    certificates: form.certificates.trim(),
    heardAbout: form.heardAbout.trim(),
    aiImageUrls,
  };

  const mainSkill: SkillEntry = {
    discipline: form.mainDiscipline ?? "",
    specifications: form.mainSpecifications,
    yearsOfExperience: form.mainYears,
  };
  const sideSkills: SkillEntry[] = form.sideSkills
    .filter((s) => s.discipline !== null)
    .map((s) => ({
      discipline: s.discipline as string,
      specifications: s.specifications,
      yearsOfExperience: s.years,
    }));
  const clients = form.clients.map((c) => c.trim()).filter((c) => c.length > 0);
  const externalLinks: ExternalLink[] = form.externalLinks
    .filter((e) => e.label.trim().length > 0 && e.url.trim().length > 0)
    .map((e) => ({ label: e.label.trim(), url: e.url.trim() }));

  const creatorData: CreatorDraft = {
    name: form.name.trim(),
    initials: buildInitials(form.name.trim()),
    companyName: form.company.trim(),
    profilePhotoUrl: photoUrl,
    artistName: form.artistName.trim() || null,
    companyRole: form.companyRole,
    mainSkill,
    sideSkills,
    specialties: form.specialties,
    software: form.software,
    services: form.services.trim(),
    externalLinks,
    featuredVideoUrls: form.videoUrls.map((u) => u.trim()).filter(Boolean),
    clients,
    primarySkill: mainSkill.discipline,
    skills: [mainSkill.discipline, ...sideSkills.map((s) => s.discipline)],
    level: experienceToLevel(form.mainYears),
    bio: form.bio.trim(),
    location: form.location.trim(),
    email: form.email.trim(),
    phone: form.phone.trim(),
    whatsapp: form.whatsapp.trim(),
    portfolio,
    gallery,
    projects,
    behance: form.behance.trim(),
    instagram: form.instagram.trim(),
    youtube: form.youtube.trim(),
    linkedin: form.linkedin.trim(),
    website: form.website.trim(),
    portfolioOther: form.otherLink.trim(),
    reviewNotes: "",
    reviewedBy: "",
    reviewedAt: "",
    reapplyAfter: "",
  };

  // Saved to the private record, never to the creator document:
  // creatorToFirestore leaves these fields out.
  return { creatorData, answers, contact: contactFromCreator(creatorData) };
}
