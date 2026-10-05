import { normalizeDiscipline, normalizeSpecification } from "@/lib/constants";
import { withoutContact } from "./creator-contact";

export type CreatorStatus =
  | "verified"
  | "verifiedEmerging"
  | "pending"
  | "notYet"
  | "rejected";

export type PriceRange = "budget" | "mid" | "premium";

export type CompanyRole = "founder" | "coFounder" | "employee" | "none";

export type Specialty =
  | "contentCreation"
  | "filmTv"
  | "musicIndustry"
  | "advertising"
  | "fashion"
  | "art"
  | "gaming"
  | "comic"
  | "editorial"
  | "architecture"
  | "documentary"
  | "educational"
  | "mediaForKids"
  | "ngoCommunication";

export interface SkillEntry {
  discipline: string;
  // Up to two. Empty means an allrounder in that discipline.
  specifications: string[];
  yearsOfExperience: number;
}

export interface ExternalLink {
  label: string;
  url: string;
}

export interface PortfolioItem {
  id: string;
  title: string;
  skill: string;
  url: string;
  coverImageUrl: string;
  videoUrl?: string | null;
  coverColors: string[];
}

// A gallery picture. Whether it was made with AI is kept in the private
// application record (creator-application.ts), because only reviewers see it.
export interface GalleryImage {
  id: string;
  imageUrl: string;
}

export interface CreatorProject {
  id: string;
  title: string;
  videoUrls: string[];
  imageUrls: string[];
}

export interface Creator {
  id: string;
  userId?: string | null;
  name: string;
  initials: string;
  companyName: string;
  profilePhotoUrl: string;

  artistName?: string | null;
  companyRole: CompanyRole;
  mainSkill: SkillEntry;
  sideSkills: SkillEntry[];
  specialties: Specialty[];
  software: string[];
  services: string;
  externalLinks: ExternalLink[];
  featuredVideoUrls: string[];
  clients: string[];

  // deprecated, kept for Firestore backward-compat only
  primarySkill: string;
  skills: string[];
  level: number;

  priceRange: PriceRange;
  bio: string;
  location: string;
  featured: boolean;
  isPublic: boolean;
  email: string;
  phone: string;
  whatsapp: string;
  status: CreatorStatus;
  // The first three are the hero images at the top of the profile.
  portfolio: PortfolioItem[];
  gallery: GalleryImage[];
  projects: CreatorProject[];
  behance: string;
  instagram: string;
  youtube: string;
  linkedin: string;
  website: string;
  portfolioOther: string;
  reviewNotes: string;
  reviewedBy: string;
  reviewedAt: string;
  reapplyAfter: string;
}

const REVIEW_FIELDS = [
  "reviewNotes",
  "reviewedBy",
  "reviewedAt",
  "reapplyAfter",
] as const;

export type PublicCreator = Omit<Creator, (typeof REVIEW_FIELDS)[number]>;

/**
 * The only shape a creator may take when it crosses into a client component.
 * The reviewer fields moved to an admin only subcollection, so in normal
 * operation there is nothing to strip; this stays as the explicit boundary and
 * as insurance against a document written before that migration.
 */
export function toPublicCreator(creator: Creator): PublicCreator {
  // Contact details are for members only. They live in a private record now,
  // but a document that has not been moved yet still carries them, so they
  // are emptied here. This is what keeps them out of every page the server
  // renders. The fields stay on the type, empty, so the layout needs no
  // special case.
  const copy: Record<string, unknown> = { ...withoutContact(creator) };
  for (const field of REVIEW_FIELDS) delete copy[field];
  return copy as unknown as PublicCreator;
}

export function experienceToLevel(years: number): number {
  if (years <= 2) return 1;
  if (years <= 5) return 2;
  return 3;
}

// Years of experience is picked from these four choices. The number stored is
// the first year of the band, so experienceToLevel still sorts it into
// Emerging, Skilled or Expert. A record saved when any number could be typed
// is shown in whichever band its number falls in.
export const EXPERIENCE_BANDS = [
  { label: "<3", years: 1 },
  { label: "3+", years: 3 },
  { label: "6+", years: 6 },
  { label: "10+", years: 10 },
] as const;

export type ExperienceBand = (typeof EXPERIENCE_BANDS)[number];

// How a skill reads everywhere it is shown: "3D Artist for Products", or
// "Photographer for Studio & Events" with two specialisations (the Notion
// onboarding concept, docs/notion/skills-example.png).
export function skillLabel(discipline: string, specifications: readonly string[]): string {
  const specs = specifications.filter((s) => s.trim());
  return specs.length ? `${discipline} for ${specs.join(" & ")}` : discipline;
}

export function experienceBand(years: number): ExperienceBand {
  if (years >= 10) return EXPERIENCE_BANDS[3];
  if (years >= 6) return EXPERIENCE_BANDS[2];
  if (years >= 3) return EXPERIENCE_BANDS[1];
  return EXPERIENCE_BANDS[0];
}

function levelToYears(level: number): number {
  switch (level) {
    case 1:
      return 2;
    case 2:
      return 4;
    case 3:
      return 8;
    default:
      return 3;
  }
}

export function levelLabel(level: number): string {
  if (level === 3) return "Expert";
  if (level === 2) return "Skilled";
  return "Emerging";
}

export function priceLabel(p: PriceRange): string {
  if (p === "premium") return "Premium";
  if (p === "mid") return "Mid-range";
  return "Budget";
}

// The same test as the public branch of the creators read rule and the
// /profile/{id} gate. Anything else is only visible to its owner and admins,
// and /profile/{id} answers 404 for it.
export function isPubliclyListed(c: {
  isPublic: boolean;
  status: CreatorStatus;
}): boolean {
  return c.isPublic && (c.status === "verified" || c.status === "verifiedEmerging");
}

export function statusLabel(s: CreatorStatus): string {
  switch (s) {
    case "verified":
      return "Verified";
    case "verifiedEmerging":
      return "Emerging";
    case "pending":
      return "Pending";
    case "notYet":
      return "Not Yet";
    case "rejected":
      return "Rejected";
  }
}

function str(v: unknown, def = ""): string {
  return typeof v === "string" ? v : def;
}
function num(v: unknown, def = 0): number {
  return typeof v === "number" ? v : def;
}
function bool(v: unknown, def = false): boolean {
  return typeof v === "boolean" ? v : def;
}
function arr<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

function skillEntryFromMap(m: unknown): SkillEntry {
  const x = (m && typeof m === "object" ? m : {}) as Record<string, unknown>;
  // Records saved before specifications became a list hold one string in
  // `specification`. Both are read, and old names are renamed.
  const list = Array.isArray(x.specifications)
    ? x.specifications.filter((s): s is string => typeof s === "string")
    : typeof x.specification === "string" && x.specification
      ? [x.specification]
      : [];
  return {
    discipline: normalizeDiscipline(str(x.discipline)),
    specifications: [...new Set(list.map(normalizeSpecification))],
    yearsOfExperience: num(x.yearsOfExperience, 1),
  };
}
function externalLinkFromMap(m: unknown): ExternalLink {
  const x = (m && typeof m === "object" ? m : {}) as Record<string, unknown>;
  return { label: str(x.label), url: str(x.url) };
}
function portfolioItemFromMap(m: unknown): PortfolioItem {
  const x = (m && typeof m === "object" ? m : {}) as Record<string, unknown>;
  return {
    id: str(x.id),
    title: str(x.title),
    skill: normalizeDiscipline(str(x.skill)),
    url: str(x.url),
    coverImageUrl: str(x.coverImageUrl),
    videoUrl: typeof x.videoUrl === "string" ? x.videoUrl : null,
    coverColors: arr<string>(x.coverColors).filter(
      (s) => typeof s === "string",
    ),
  };
}

function galleryImageFromMap(m: unknown): GalleryImage {
  const x = (m && typeof m === "object" ? m : {}) as Record<string, unknown>;
  return { id: str(x.id), imageUrl: str(x.imageUrl) };
}
function strings(v: unknown): string[] {
  return arr<unknown>(v).filter((s): s is string => typeof s === "string");
}
function projectFromMap(m: unknown): CreatorProject {
  const x = (m && typeof m === "object" ? m : {}) as Record<string, unknown>;
  return {
    id: str(x.id),
    title: str(x.title),
    videoUrls: strings(x.videoUrls),
    imageUrls: strings(x.imageUrls),
  };
}

const STATUSES: CreatorStatus[] = [
  "verified",
  "verifiedEmerging",
  "pending",
  "notYet",
  "rejected",
];
const PRICE_RANGES: PriceRange[] = ["budget", "mid", "premium"];
const COMPANY_ROLES: CompanyRole[] = [
  "founder",
  "coFounder",
  "employee",
  "none",
];
const SPECIALTIES: Specialty[] = [
  "contentCreation",
  "filmTv",
  "musicIndustry",
  "advertising",
  "fashion",
  "art",
  "gaming",
  "comic",
  "editorial",
  "architecture",
  "documentary",
  "educational",
  "mediaForKids",
  "ngoCommunication",
];

export function creatorFromFirestore(
  id: string,
  data: Record<string, unknown>,
): Creator {
  const primarySkillOld = str(data.primarySkill);
  const skillsOld = arr<unknown>(data.skills).filter(
    (s): s is string => typeof s === "string",
  );
  const levelOld = num(data.level, 1);

  const mainSkill = data.mainSkill
    ? skillEntryFromMap(data.mainSkill)
    : {
        discipline: normalizeDiscipline(primarySkillOld),
        specifications: [],
        yearsOfExperience: levelToYears(levelOld),
      };

  const status = STATUSES.includes(data.status as CreatorStatus)
    ? (data.status as CreatorStatus)
    : "pending";
  const priceRange = PRICE_RANGES.includes(data.priceRange as PriceRange)
    ? (data.priceRange as PriceRange)
    : "mid";
  const companyRole = COMPANY_ROLES.includes(data.companyRole as CompanyRole)
    ? (data.companyRole as CompanyRole)
    : "none";

  return {
    id,
    userId: typeof data.userId === "string" ? data.userId : null,
    name: str(data.name),
    initials: str(data.initials),
    companyName: str(data.companyName),
    profilePhotoUrl: str(data.profilePhotoUrl),

    artistName: typeof data.artistName === "string" ? data.artistName : null,
    companyRole,
    mainSkill,
    sideSkills: arr<unknown>(data.sideSkills).map(skillEntryFromMap),
    specialties: arr<unknown>(data.specialties)
      .filter((s): s is string => typeof s === "string")
      .filter((s): s is Specialty => SPECIALTIES.includes(s as Specialty)),
    software: arr<unknown>(data.software).filter(
      (s): s is string => typeof s === "string",
    ),
    services: str(data.services),
    externalLinks: arr<unknown>(data.externalLinks).map(externalLinkFromMap),
    featuredVideoUrls: arr<unknown>(data.featuredVideoUrls).filter(
      (s): s is string => typeof s === "string",
    ),
    clients: arr<unknown>(data.clients).filter(
      (s): s is string => typeof s === "string",
    ),

    primarySkill: primarySkillOld,
    skills: skillsOld,
    level: levelOld,

    priceRange,
    bio: str(data.bio),
    location: str(data.location),
    featured: bool(data.featured),
    isPublic: bool(data.isPublic, true),
    email: str(data.email),
    phone: str(data.phone),
    whatsapp: str(data.whatsapp),
    status,
    portfolio: arr<unknown>(data.portfolio).map(portfolioItemFromMap),
    gallery: arr<unknown>(data.gallery)
      .map(galleryImageFromMap)
      .filter((g) => g.imageUrl),
    projects: arr<unknown>(data.projects).map(projectFromMap),
    behance: str(data.behance),
    instagram: str(data.instagram),
    youtube: str(data.youtube),
    linkedin: str(data.linkedin),
    website: str(data.website),
    portfolioOther: str(data.portfolioOther),
    reviewNotes: str(data.reviewNotes),
    reviewedBy: str(data.reviewedBy),
    reviewedAt: str(data.reviewedAt),
    reapplyAfter: str(data.reapplyAfter),
  };
}

/**
 * The applicant-writable subset of a creator record. userId, status,
 * isPublic and featured are admin-owned state (see the comment inside
 * creatorToFirestore below), so a creator's own write path never has a
 * reason to hold them.
 */
export type CreatorDraft = Omit<
  Creator,
  "id" | "userId" | "status" | "isPublic" | "featured"
>;

// `specification` keeps the first specialisation as a plain string, so a
// reader that predates the list still shows something sensible.
function skillEntryToFirestore(s: SkillEntry) {
  return {
    discipline: s.discipline,
    specifications: s.specifications,
    specification: s.specifications[0] ?? null,
    yearsOfExperience: s.yearsOfExperience,
  };
}

export function creatorToFirestore(c: CreatorDraft) {
  return {
    name: c.name,
    initials: c.initials,
    companyName: c.companyName,
    profilePhotoUrl: c.profilePhotoUrl,

    artistName: c.artistName ?? null,
    companyRole: c.companyRole,
    mainSkill: skillEntryToFirestore(c.mainSkill),
    sideSkills: c.sideSkills.map(skillEntryToFirestore),
    specialties: c.specialties,
    software: c.software,
    services: c.services,
    featuredVideoUrls: c.featuredVideoUrls,
    clients: c.clients,

    primarySkill: c.mainSkill.discipline,
    skills: [c.mainSkill.discipline, ...c.sideSkills.map((s) => s.discipline)],
    level: experienceToLevel(c.mainSkill.yearsOfExperience),

    priceRange: c.priceRange,
    bio: c.bio,
    location: c.location,
    portfolio: c.portfolio,
    gallery: c.gallery,
    projects: c.projects,
    // email, phone, whatsapp, the website, the social links, portfolioOther
    // and externalLinks are intentionally absent: they live at
    // creators/{id}/contact/current now, for members only. The public
    // directory reads this whole document without signing in, so emitting
    // them here would hand every creator's contact details to anyone.
    // userId/status/isPublic/featured are intentionally absent: they are
    // admin-owned state, not the applicant's to write. A creator can update
    // their own document, so emitting them here would let an edit silently
    // unpublish a verified creator, demote their status back to pending, and
    // reassign the record's ownership to whoever happened to submit the
    // edit (including an admin fixing a typo on someone else's profile).
    // addCreator sets userId/status/isPublic/featured explicitly at create
    // time instead, and upsertCreator never touches them.
    //
    // reviewNotes/reviewedBy/reviewedAt/reapplyAfter are intentionally absent:
    // they live at creators/{id}/review/current now. This function is on the
    // creator's own write path (a creator can update their own document), so
    // emitting them here would let a creator overwrite the admin-only note
    // the console displays about them, and would also undo the migration by
    // repopulating fields it removed.
  };
}
