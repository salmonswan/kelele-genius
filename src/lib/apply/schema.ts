import type {
  CompanyRole,
  PriceRange,
  Specialty,
} from "@/types/creator";

export interface SideSkillEntry {
  discipline: string | null;
  specification: string | null;
  years: number;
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
  mainSpecification: string | null;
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
  location: "Kampala",
  bio: "",
  photoFile: null,
  photoUrl: null,

  mainDiscipline: null,
  mainSpecification: null,
  mainYears: 1,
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

export function canProceed(step: number, v: ApplyForm): boolean {
  switch (step) {
    case 0:
      return (
        v.name.trim().length > 0 &&
        v.email.trim().length > 0 &&
        v.phone.trim().length > 0 &&
        v.bio.trim().length > 0
      );
    case 1:
      return v.mainDiscipline !== null && v.mainYears > 0;
    case 5: {
      const complete = v.samples.filter(
        (s) => s.title.trim().length > 0 && (s.file !== null || s.uploadedUrl),
      );
      return complete.length >= 3;
    }
    default:
      return true;
  }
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
