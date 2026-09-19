import type {
  CompanyRole,
  PriceRange,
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

export interface WorkSampleEntry {
  title: string;
  skill: string | null;
  file: File | null;
  uploadedUrl: string | null;
  fileName: string | null;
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
  photoFile: Blob | null; // cropped, not yet uploaded
  photoUrl: string | null; // already uploaded, used when editing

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
  priceRange: PriceRange;

  // Step 4
  behance: string;
  instagram: string;
  youtube: string;
  linkedin: string;
  website: string;
  otherLink: string;
  featuredVideo: string;
  externalLinks: ExternalLinkEntry[];

  // Step 5
  samples: WorkSampleEntry[];
}

export const TOTAL_STEPS = 7;

export const BIO_MAX_LENGTH = 500;

export const SERVICES_MAX_LENGTH = 500;

// Besides the main skill. The form shows three skills in all.
export const MAX_SIDE_SKILLS = 2;

export const MAX_INDUSTRIES = 5;

// Listed tools and tools typed in by hand count together.
export const MAX_TOOLS = 10;

export const STEP_TITLES = [
  "About You",
  "Skills",
  "Specialties",
  "Services",
  "Links",
  "Samples",
  "Review",
] as const;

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

  mainDiscipline: null,
  mainSpecifications: [],
  mainYears: 0,
  sideSkills: [],

  specialties: [],
  software: [],
  customSoftware: "",

  services: "",
  clients: [],
  priceRange: "mid",

  behance: "",
  instagram: "",
  youtube: "",
  linkedin: "",
  website: "",
  otherLink: "",
  featuredVideo: "",
  externalLinks: [],

  samples: [
    { title: "", skill: null, file: null, uploadedUrl: null, fileName: null },
    { title: "", skill: null, file: null, uploadedUrl: null, fileName: null },
    { title: "", skill: null, file: null, uploadedUrl: null, fileName: null },
  ],
};

// A required field the person has not filled in yet, with the words to show
// beside it. field matches the id the step gives that field, so the wizard can
// scroll to the first one.
export interface StepProblem {
  field: string;
  message: string;
}

export function completeSampleCount(v: ApplyForm): number {
  return v.samples.filter(
    (s) => s.title.trim().length > 0 && (s.file !== null || s.uploadedUrl),
  ).length;
}

// Listed in the order the fields appear on the page.
export function stepProblems(step: number, v: ApplyForm): StepProblem[] {
  const problems: StepProblem[] = [];
  const need = (field: string, filled: boolean, message: string) => {
    if (!filled) problems.push({ field, message });
  };
  switch (step) {
    case 0:
      need("name", v.name.trim().length > 0, "Enter your full name.");
      need("email", v.email.trim().length > 0, "Enter your email address.");
      need("phone", v.phone.trim().length > 0, "Enter your phone number.");
      // A profile saved before the district list keeps its old free text
      // until someone edits it, and then has to pick from the list.
      if (v.location.trim().length === 0) {
        need("location", false, "Choose your district.");
      } else {
        need("location", isUgandaDistrict(v.location), "Choose your district from the list.");
      }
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
    case 5: {
      const count = completeSampleCount(v);
      need(
        "samples",
        count >= 3,
        `Add at least 3 samples, each with a title and a cover image. You have ${count} so far.`,
      );
      break;
    }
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
