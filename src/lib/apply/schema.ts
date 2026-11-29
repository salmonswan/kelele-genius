import type {
  CompanyRole,
  Specialty,
} from "@/types/creator";
import { isUgandaDistrict } from "@/lib/uganda-districts";
import { skillsList, softwareList } from "@/lib/constants";

export interface SideSkillEntry {
  discipline: string | null;
  specifications: string[];
  years: number; // 0 until a choice is made
}

export interface ExternalLinkEntry {
  label: string;
  url: string;
}

// A picture slot: a newly picked (and already shrunk) file, the address of
// one already stored, or both while the upload is in the air. The picture is
// sent the moment it is picked, so by submit time uploadedUrl is normally
// already filled in. `token` names the upload that will fill it, and is null
// whenever nothing is on its way. See src/lib/apply/uploads.ts.
export interface ImageEntry {
  file: Blob | null;
  uploadedUrl: string | null;
  fileName: string | null;
  token: string | null;
}

export interface GalleryEntry extends ImageEntry {
  ai: boolean;
}

export interface ProjectEntry {
  title: string;
  description: string;
  videoUrls: string[];
  images: ImageEntry[];
}

export interface ApplyForm {
  // Step 0
  name: string;
  artistName: string;
  email: string;
  phone: string;
  whatsapp: string;
  company: string;
  companyRole: CompanyRole;
  location: string;
  bio: string;
  photoFile: Blob | null; // the cropped picture, shown while it uploads
  photoUrl: string | null; // its stored address, filled in once it lands
  photoToken: string | null; // names the upload on its way, else null

  // Step 1
  mainDiscipline: string | null;
  mainSpecifications: string[];
  mainYears: number;
  sideSkills: SideSkillEntry[];

  // Step 2
  specialties: Specialty[];
  software: string[];
  customSoftware: string;

  // Step 3
  services: string;
  clients: string[];

  // Step 4
  behance: string;
  instagram: string;
  youtube: string;
  linkedin: string;
  website: string;
  otherLink: string;
  externalLinks: ExternalLinkEntry[];

  // Step 5
  heroImages: ImageEntry[]; // always HERO_COUNT slots
  videoUrls: string[];
  gallery: GalleryEntry[];
  projects: ProjectEntry[];

  // Step 6. Only reviewers see these.
  references: string;
  comments: string;
  certificates: string;
  heardAbout: string;
  termsAccepted: boolean;
}

// Steps change the form through this. A picture can finish shrinking after
// the person has changed something else, so changes that build on a list
// pass a function of the latest form rather than a copy taken earlier.
export type SetForm = (
  patch: Partial<ApplyForm> | ((prev: ApplyForm) => Partial<ApplyForm>),
) => void;

export const TOTAL_STEPS = 7;

export const BIO_MAX_LENGTH = 500;

export const SERVICES_MAX_LENGTH = 500;

// Besides the main skill. The form shows three skills in all.
export const MAX_SIDE_SKILLS = 2;

export const MAX_INDUSTRIES = 5;

// Listed tools and tools typed in by hand count together.
export const MAX_TOOLS = 10;

export const HERO_COUNT = 3;
export const MAX_VIDEOS = 3;
export const MAX_GALLERY = 9;
export const MAX_PROJECTS = 5;
export const MAX_PROJECT_VIDEOS = 3;
export const MAX_PROJECT_IMAGES = 6;
export const MAX_PROJECT_DESCRIPTION = 300;

// Pictures bigger than this are made smaller in the browser before upload.
export const IMAGE_MAX_BYTES = 2 * 1024 * 1024;

export const emptyImage = (): ImageEntry => ({
  file: null,
  uploadedUrl: null,
  fileName: null,
  token: null,
});

export const STEP_TITLES = [
  "About You",
  "Skills",
  "Industries",
  "Services",
  "Links",
  "Uploads",
  "Review",
] as const;

// Where every picture is picked, so where a failed upload has to be put
// right. Read from the titles so the two cannot drift apart.
export const UPLOADS_STEP = STEP_TITLES.indexOf("Uploads");

export const emptyForm: ApplyForm = {
  name: "",
  artistName: "",
  email: "",
  phone: "",
  whatsapp: "",
  company: "",
  companyRole: "none",
  location: "",
  bio: "",
  photoFile: null,
  photoUrl: null,
  photoToken: null,

  mainDiscipline: null,
  mainSpecifications: [],
  mainYears: 0,
  sideSkills: [],

  specialties: [],
  software: [],
  customSoftware: "",

  services: "",
  clients: [],

  behance: "",
  instagram: "",
  youtube: "",
  linkedin: "",
  website: "",
  otherLink: "",
  externalLinks: [],

  heroImages: [emptyImage(), emptyImage(), emptyImage()],
  videoUrls: [""],
  gallery: [],
  projects: [],

  references: "",
  comments: "",
  certificates: "",
  heardAbout: "",
  termsAccepted: false,
};

// A required field the person has not filled in yet, with the words to show
// beside it. field matches the id the step gives that field, so the wizard can
// scroll to the first one.
export interface StepProblem {
  field: string;
  message: string;
}

export const hasImage = (e: ImageEntry) => e.file !== null || !!e.uploadedUrl;

export function heroCount(v: ApplyForm): number {
  return v.heroImages.filter(hasImage).length;
}

// A full address, so the profile can link to it or play it.
export function isWebLink(s: string): boolean {
  return /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(s.trim());
}

export const LINK_MESSAGE = "Paste the full link, starting with https://";

// People often paste an address without its start, like behance.net/name
// or www.instagram.com/name. Rather than refuse it, put https:// in front.
// Only something shaped like an address gets it: words, dots, and a name
// ending such as .com, with nothing else in front. "my site" stays as it is
// and is still refused.
const BARE_ADDRESS = /^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:[/?#]\S*)?$/i;

export function withLinkScheme(s: string): string {
  const v = s.trim();
  return BARE_ADDRESS.test(v) ? `https://${v}` : s;
}

// The same for Instagram, where a bare value is normally a handle. A handle
// may hold dots ("my.name"), so only an instagram.com address gets https://.
function withInstagramScheme(s: string): string {
  const v = s.trim();
  return /^(?:www\.)?instagram\.com\//i.test(v) ? `https://${v}` : s;
}

// Every link in the form, with https:// added where it was left out. The
// wizard shows the result when the person presses Continue, the checks read
// it, and the saved record is built from it.
export function addLinkSchemes(v: ApplyForm): ApplyForm {
  return {
    ...v,
    website: withLinkScheme(v.website),
    youtube: withLinkScheme(v.youtube),
    behance: withLinkScheme(v.behance),
    linkedin: withLinkScheme(v.linkedin),
    otherLink: withLinkScheme(v.otherLink),
    instagram: withInstagramScheme(v.instagram),
    externalLinks: v.externalLinks.map((e) => ({ ...e, url: withLinkScheme(e.url) })),
    videoUrls: v.videoUrls.map(withLinkScheme),
    projects: v.projects.map((p) => ({ ...p, videoUrls: p.videoUrls.map(withLinkScheme) })),
  };
}

// An Instagram handle, with or without the @, or the full link. Everything
// else on the Links step has to be a full link.
export function isInstagram(s: string): boolean {
  const v = s.trim();
  if (!v) return true;
  if (/^https?:\/\//i.test(v)) return isWebLink(v);
  return /^@?[A-Za-z0-9._]{1,30}$/.test(v);
}

export const INSTAGRAM_MESSAGE =
  "Use your handle, like @yourname, or the full link.";

// Something, an @, something, a dot, something. Enough to catch a typo or
// a phone number typed into the email box; the real check is the account.
export function isEmail(s: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
}

export const EMAIL_MESSAGE = "Check your email address. It should look like name@example.com.";

// A project the person added but left completely empty is dropped on save.
export function projectHasContent(p: ProjectEntry): boolean {
  return (
    p.title.trim().length > 0 ||
    p.description.trim().length > 0 ||
    p.videoUrls.some((u) => u.trim().length > 0) ||
    p.images.some(hasImage)
  );
}

// Listed in the order the fields appear on the page.
export function stepProblems(step: number, raw: ApplyForm): StepProblem[] {
  const v = addLinkSchemes(raw);
  const problems: StepProblem[] = [];
  const need = (field: string, filled: boolean, message: string) => {
    if (!filled) problems.push({ field, message });
  };
  switch (step) {
    case 0:
      need("name", v.name.trim().length > 0, "Enter your full name.");
      if (v.bio.trim().length === 0) {
        need("bio", false, "Write your creator statement.");
      } else {
        // The box stops typing at the limit, so this only catches a longer
        // statement saved before the limit existed.
        need(
          "bio",
          v.bio.trim().length <= BIO_MAX_LENGTH,
          `Keep it to ${BIO_MAX_LENGTH} characters. It has ${v.bio.trim().length} now.`,
        );
      }
      // A profile saved before the district list keeps its old free text
      // until someone edits it, and then has to pick from the list.
      if (v.location.trim().length === 0) {
        need("location", false, "Choose your district.");
      } else {
        need("location", isUgandaDistrict(v.location), "Choose your district from the list.");
      }
      if (v.email.trim().length === 0) {
        need("email", false, "Enter your email address.");
      } else {
        need("email", isEmail(v.email), EMAIL_MESSAGE);
      }
      need("phone", v.phone.trim().length > 0, "Enter your phone number.");
      break;
    case 1:
      if (v.mainDiscipline === null) {
        need("mainDiscipline", false, "Choose your main discipline.");
      } else {
        need("mainDiscipline", skillsList.includes(v.mainDiscipline), "Choose a discipline from the list.");
      }
      need("mainYears", v.mainYears > 0, "Choose your years of experience.");
      // Rows without a discipline are left out when saving, so only a
      // filled row needs its other fields.
      v.sideSkills.forEach((s, i) => {
        if (s.discipline === null) return;
        if (i >= MAX_SIDE_SKILLS) {
          need(`side-${i}-discipline`, false, "You can show up to three skills. Clear this one.");
          return;
        }
        need(`side-${i}-discipline`, skillsList.includes(s.discipline), "Choose a discipline from the list.");
        need(`side-${i}-years`, s.years > 0, "Choose your years of experience.");
      });
      break;
    case 2: {
      const industries = v.specialties.length;
      need(
        "specialties",
        industries <= MAX_INDUSTRIES,
        `You can pick up to ${MAX_INDUSTRIES} industries. You have ${industries}, so remove ${industries - MAX_INDUSTRIES}.`,
      );
      // Tools still sitting in the other-tools box are added on Continue,
      // so they count too. A profile saved before the limit may also have
      // more than ten.
      const total = addTools(v.software, v.customSoftware, softwareList).length;
      need(
        "software",
        total <= MAX_TOOLS,
        `You can pick up to ${MAX_TOOLS} tools. You have ${total}, so remove ${total - MAX_TOOLS}.`,
      );
      break;
    }
    case 3:
      // The box stops typing at the limit, so this only catches longer
      // services saved before the limit existed.
      need(
        "services",
        v.services.trim().length <= SERVICES_MAX_LENGTH,
        `Keep it to ${SERVICES_MAX_LENGTH} characters. It has ${v.services.trim().length} now.`,
      );
      break;
    case 4: {
      // Until now only the video boxes were checked, so "my site" went
      // through as a website and ended up on the profile as a dead link.
      const links: [string, string][] = [
        ["website", v.website],
        ["youtube", v.youtube],
        ["behance", v.behance],
        ["linkedin", v.linkedin],
        ["otherLink", v.otherLink],
      ];
      for (const [field, value] of links) {
        if (value.trim()) need(field, isWebLink(value), LINK_MESSAGE);
      }
      need("instagram", isInstagram(v.instagram), INSTAGRAM_MESSAGE);
      v.externalLinks.forEach((e, i) => {
        const label = e.label.trim();
        const url = e.url.trim();
        if (!label && !url) return;
        need(`external-${i}-label`, label.length > 0, "Give this link a name.");
        need(`external-${i}-url`, isWebLink(url), LINK_MESSAGE);
      });
      break;
    }
    case 5: {
      need("photo", !!(v.photoFile || v.photoUrl), "Add a profile picture.");
      const heroes = heroCount(v);
      need(
        "heroImages",
        heroes === HERO_COUNT,
        `Add all three hero images. You have ${heroes} so far.`,
      );
      v.videoUrls.forEach((u, i) => {
        if (u.trim()) need(`video-${i}`, isWebLink(u), LINK_MESSAGE);
      });
      v.projects.forEach((p, i) => {
        if (!projectHasContent(p)) return;
        need(`project-${i}-title`, p.title.trim().length > 0, "Give this project a title.");
        need(
          `project-${i}-description`,
          p.description.trim().length <= MAX_PROJECT_DESCRIPTION,
          `Keep the description to ${MAX_PROJECT_DESCRIPTION} characters.`,
        );
        p.videoUrls.forEach((u, j) => {
          if (u.trim()) need(`project-${i}-video-${j}`, isWebLink(u), LINK_MESSAGE);
        });
      });
      break;
    }
    case 6:
      need(
        "terms",
        v.termsAccepted,
        "Tick the box to confirm your details and accept the Terms and Conditions.",
      );
      break;
  }
  return problems;
}

export function canProceed(step: number, v: ApplyForm): boolean {
  return stepProblems(step, v).length === 0;
}

export const SAMPLE_GRADIENT_COLORS: string[][] = [
  ["#667eea", "#764ba2"],
  ["#f093fb", "#f5576c"],
  ["#4facfe", "#00f2fe"],
  ["#fa709a", "#fee140"],
  ["#30cfd0", "#330867"],
  ["#ff9a9e", "#fecfef"],
  ["#ffecd2", "#fcb69f"],
  ["#a8edea", "#fed6e3"],
];

// Fills an empty name or email from the signed-in account. Someone who just
// typed both on the join screen should not have to type them again. A field
// the person has already filled in is never overwritten.
export function prefillFromAccount(
  form: ApplyForm,
  account: { name: string; email: string },
): ApplyForm {
  return {
    ...form,
    name: form.name.trim() ? form.name : account.name,
    email: form.email.trim() ? form.email : account.email,
  };
}

// Adds the tools typed into the "other tools" box. Tools are separated by
// commas and each becomes its own entry. A tool already on the list is picked
// by its listed name, and nothing is added twice, whatever the capitals.
export function addTools(
  current: string[],
  typed: string,
  listed: readonly string[],
): string[] {
  const key = (s: string) => s.toLowerCase();
  const seen = new Set(current.map(key));
  const added: string[] = [];
  for (const piece of typed.split(",")) {
    const name = piece.trim().replace(/\s+/g, " ");
    if (!name || seen.has(key(name))) continue;
    seen.add(key(name));
    added.push(listed.find((l) => key(l) === key(name)) ?? name);
  }
  return added.length ? [...current, ...added] : current;
}
