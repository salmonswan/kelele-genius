// One reviewer's score sheet for one application, following the Genius
// Evaluation page in docs/notion. Scores run 1 to 5; 0 means "not scored" and
// is left out of every average. Minimums and red flags are yes or no.
//
// These live in creators/{id}/scores/{reviewerUid}, NOT under
// creators/{id}/review, because the applicant can read the review document by
// design and must never read the scores or the reviewer's comments about them.

export type Band = "pass" | "close" | "below";

export const MINIMUM_KEYS = [
  "completeApplication",
  "profilePhoto",
  "portfolioMinimum",
] as const;
export type MinimumKey = (typeof MINIMUM_KEYS)[number];

export const MINIMUM_LABELS: Record<MinimumKey, string> = {
  completeApplication: "Application fully completed",
  profilePhoto: "Good profile photo",
  portfolioMinimum: "At least 3 projects submitted",
};

export const RED_FLAG_KEYS = [
  "noFalsehoods",
  "noUndisclosedAi",
  "noFalseAuthorship",
] as const;
export type RedFlagKey = (typeof RED_FLAG_KEYS)[number];

// Each label states the CLEAR state, so a ticked box always means "fine".
export const RED_FLAG_LABELS: Record<RedFlagKey, string> = {
  noFalsehoods: "No falsehoods or wrong claims",
  noUndisclosedAi: "No undisclosed AI contribution",
  noFalseAuthorship: "No false authorship or wrongly claimed credits",
};

export const OVERALL_KEYS = ["creativityTaste", "conduct", "communication"] as const;
export type OverallKey = (typeof OVERALL_KEYS)[number];

export const CREATIVE_KEYS = [
  "compositions",
  "concepts",
  "creativeVoice",
  "portfolioSelection",
  "finishQuality",
] as const;
export type CreativeKey = (typeof CREATIVE_KEYS)[number];

export const TECHNICAL_KEYS = ["outputQuality", "innovation", "onlinePresence"] as const;
export type TechnicalKey = (typeof TECHNICAL_KEYS)[number];

export const PROFESSIONAL_KEYS = [
  "clientExperience",
  "clientReferences",
  "writing",
  "cleanApplication",
  "collaborations",
] as const;
export type ProfessionalKey = (typeof PROFESSIONAL_KEYS)[number];

export interface Criterion {
  key: string;
  label: string;
  hint: string;
}

export const OVERALL_CRITERIA: Criterion[] = [
  { key: "creativityTaste", label: "Creativity and taste", hint: "Overall impression" },
  { key: "conduct", label: "Conduct and compliance", hint: "" },
  {
    key: "communication",
    label: "Communication with Genius",
    hint: "Responsiveness and good communication with the administrators",
  },
];

export const CREATIVE_CRITERIA: Criterion[] = [
  {
    key: "compositions",
    label: "Compositions",
    hint: "Layouts, typography, use of colour, editing, design, general design sensibility",
  },
  {
    key: "concepts",
    label: "Concepts",
    hint: "Strength of ideas, storytelling, ability to think conceptually",
  },
  {
    key: "creativeVoice",
    label: "Creative voice",
    hint: "Originality, range, out of the box ideas, unique visuals",
  },
  {
    key: "portfolioSelection",
    label: "Portfolio selection",
    hint: "Curation, quality over quantity, consistency, nothing that stands out badly",
  },
  {
    key: "finishQuality",
    label: "Finish quality",
    hint: "Attention to detail, visible passion, the extra mile",
  },
];

export const TECHNICAL_CRITERIA: Criterion[] = [
  {
    key: "outputQuality",
    label: "Output quality",
    hint: "Resolution, render quality, exposure, cleanliness",
  },
  {
    key: "innovation",
    label: "Innovation",
    hint: "Range of tools, modern tools, good use of AI, moving between tools",
  },
  {
    key: "onlinePresence",
    label: "Online presence",
    hint: "Good socials and website, consistency",
  },
];

export const PROFESSIONAL_CRITERIA: Criterion[] = [
  {
    key: "clientExperience",
    label: "Client experience",
    hint: "Only personal work, or work for clients worth noting",
  },
  {
    key: "clientReferences",
    label: "Client references",
    hint: "Client proof, testimonials visible",
  },
  {
    key: "writing",
    label: "Writing",
    hint: "Clear and coherent answers in the application",
  },
  {
    key: "cleanApplication",
    label: "Clean application",
    hint: "Care, completeness and consistency",
  },
  {
    key: "collaborations",
    label: "Collaborations",
    hint: "Signs of successful collaboration, across disciplines",
  },
];

// The extra technical line for the disciplines the spec names. Every other
// discipline in the form has none yet, and gets no extra line at all rather
// than a borrowed one.
export const DISCIPLINE_CRITERIA: Record<string, Criterion> = {
  Photographer: {
    key: "variety",
    label: "Variety",
    hint: "Handles diverse settings: studio, outdoor, events, street",
  },
  Cinematographer: {
    key: "variety",
    label: "Variety",
    hint: "Handles diverse settings: studio, outdoor, events, street",
  },
  "Graphic Designer": {
    key: "typography",
    label: "Typography",
    hint: "Excellent type handling and clear visual hierarchy",
  },
  "Video Editor": {
    key: "editQuality",
    label: "Quality of edits",
    hint: "Storytelling through the edit",
  },
  "Motion Designer": {
    key: "expressiveAnimation",
    label: "Expressive animation",
    hint: "Timing, easing and the feel of the motion",
  },
  "2D Animator": {
    key: "expressiveAnimation",
    label: "Expressive animation",
    hint: "Timing, easing and the feel of the motion",
  },
  "3D Artist": {
    key: "breadthOfSkills",
    label: "Breadth of skills",
    hint: "Modelling, rigging, lighting, animation",
  },
  Illustrator: {
    key: "characterColour",
    label: "Character and colour",
    hint: "Character design, figurative drawing, use of colour",
  },
};

export function disciplineCriterion(discipline: string): Criterion | null {
  return DISCIPLINE_CRITERIA[discipline] ?? null;
}

export interface CreatorScore {
  reviewerUid: string;
  reviewerName: string;
  // A peer reviewer scores and then hands the sheet over: "ready" says this
  // sheet is finished and the application is waiting on an admin. Only an
  // admin verifies, turns down or publishes, so this flag is the whole of a
  // reviewer's say in the decision.
  ready: boolean;
  readyAt: string;
  minimums: Record<MinimumKey, boolean>;
  redFlags: Record<RedFlagKey, boolean>;
  overall: Record<string, number>;
  creative: Record<string, number>;
  technical: Record<string, number>;
  professional: Record<string, number>;
  judgement: number;
  comments: {
    overall: string;
    creative: string;
    technical: string;
    professional: string;
  };
}

export function emptyScore(reviewerUid = "", reviewerName = ""): CreatorScore {
  return {
    reviewerUid,
    reviewerName,
    ready: false,
    readyAt: "",
    minimums: { completeApplication: false, profilePhoto: false, portfolioMinimum: false },
    redFlags: { noFalsehoods: false, noUndisclosedAi: false, noFalseAuthorship: false },
    overall: {},
    creative: {},
    technical: {},
    professional: {},
    judgement: 0,
    comments: { overall: "", creative: "", technical: "", professional: "" },
  };
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

// A score outside 0 to 5, or anything that is not a number, reads as 0, which
// means the line was never scored and drops out of the average.
function scoreMap(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== "object") return out;
  for (const [k, raw] of Object.entries(v as Record<string, unknown>)) {
    const n = typeof raw === "number" && Number.isFinite(raw) ? Math.round(raw) : 0;
    out[k] = n >= 1 && n <= 5 ? n : 0;
  }
  return out;
}

function flagMap<K extends string>(v: unknown, keys: readonly K[]): Record<K, boolean> {
  const src = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const out = {} as Record<K, boolean>;
  for (const k of keys) out[k] = src[k] === true;
  return out;
}

export function scoreFromFirestore(
  uid: string,
  data: Record<string, unknown>,
): CreatorScore {
  const comments = (data.comments && typeof data.comments === "object"
    ? data.comments
    : {}) as Record<string, unknown>;
  const judgementRaw =
    typeof data.judgement === "number" && Number.isFinite(data.judgement)
      ? Math.round(data.judgement)
      : 0;
  return {
    reviewerUid: str(data.reviewerUid) || uid,
    reviewerName: str(data.reviewerName),
    ready: data.ready === true,
    readyAt: str(data.readyAt),
    minimums: flagMap(data.minimums, MINIMUM_KEYS),
    redFlags: flagMap(data.redFlags, RED_FLAG_KEYS),
    overall: scoreMap(data.overall),
    creative: scoreMap(data.creative),
    technical: scoreMap(data.technical),
    professional: scoreMap(data.professional),
    judgement: Math.min(3, Math.max(0, judgementRaw)),
    comments: {
      overall: str(comments.overall),
      creative: str(comments.creative),
      technical: str(comments.technical),
      professional: str(comments.professional),
    },
  };
}
