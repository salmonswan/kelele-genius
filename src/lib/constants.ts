import type { Specialty } from "@/types/creator";

// Each discipline and its optional specialisations, in the order the form
// lists them. A creator picks up to two specialisations, or none to be an
// allrounder.
export const disciplineSpecifications: Record<string, string[]> = {
  Photographer: ["Events", "Nature", "Studio"],
  Cinematographer: ["Documentary"],
  "Video Editor": [],
  "2D Animator": [],
  "3D Artist": [
    "Modelling",
    "Rigging",
    "Architecture",
    "Animation",
    "Products",
    "Game Development",
  ],
  "Motion Designer": ["Animation", "VFX", "Live-Events"],
  "Graphic Designer": ["Branding", "Print", "Online"],
  Illustrator: ["Character Design", "Storyboarding", "Concept Art", "Comics"],
  "Set Designer": [],
  "Audio Producer": ["Composing", "Sounddesign"],
  Director: ["Film", "Animation", "Documentary"],
  "Film Producer": ["Animation", "Events"],
  Writer: ["Screen", "Comics"],
  "AI Visual Creator": [],
  "Content Creator": [],
  Actor: [],
};

export const MAX_SPECIFICATIONS = 2;

// Names saved before the lists above were revised. They are renamed when a
// record is read, so old profiles show and filter under the current names.
// A discipline that was dropped (Scenography) keeps its name until the
// creator edits the profile and picks one from the list.
const RENAMED_DISCIPLINES: Record<string, string> = {
  "AI Specialist": "AI Visual Creator",
};

export function normalizeDiscipline(name: string): string {
  return RENAMED_DISCIPLINES[name] ?? name;
}

// Old specifications read "for event", "for Branding" and so on.
const RENAMED_SPECIFICATIONS: Record<string, string> = {
  event: "Events",
};

export function normalizeSpecification(name: string): string {
  if (!name.startsWith("for ")) return name;
  const rest = name.slice(4).trim();
  return RENAMED_SPECIFICATIONS[rest] ?? rest.charAt(0).toUpperCase() + rest.slice(1);
}

export const skillsList = Object.keys(disciplineSpecifications);

export const softwareList = [
  "Adobe Photoshop",
  "Adobe Lightroom",
  "Adobe Premiere Pro",
  "DaVinci Resolve",
  "Final Cut Pro",
  "Capcut",
  "Instagram Edit",
  "Toon Boom Harmony",
  "Adobe Animate",
  "Moho Pro (Anime Studio)",
  "TVPaint",
  "Clip Studio Paint",
  "Adobe Illustrator",
  "Adobe InDesign",
  "Affinity",
  "Canva",
  "Cinema 4D",
  "Blender",
  "Maya",
  "Spline",
  "Adobe After Effects",
  "Cavalry",
  "Rive",
  "Logic",
  "Adobe Audition",
  "Audacity",
  "Procreate",
  "GIMP",
  "Canon",
  "Sony",
  "Blackmagic",
];

export const specialtyLabels: Record<Specialty, string> = {
  contentCreation: "Content Creation",
  filmTv: "Film/TV",
  musicIndustry: "Music Industry",
  advertising: "Advertising",
  fashion: "Fashion",
  art: "Art",
  gaming: "Gaming",
  comic: "Comic",
  editorial: "Editorial",
  architecture: "Architecture",
  documentary: "Documentary",
  educational: "Educational",
  mediaForKids: "Media for Kids",
  ngoCommunication: "NGO Communication",
};

export const DEFAULT_COVER_GRADIENTS: string[][] = [
  ["#667eea", "#764ba2"],
  ["#f093fb", "#f5576c"],
  ["#4facfe", "#00f2fe"],
];

export function gradientCss(colors: string[]): string {
  if (colors.length === 0) {
    return "linear-gradient(135deg, #667eea 0%, #764ba2 100%)";
  }
  const stops = colors
    .map((c, i) => {
      const hex = c.startsWith("#") ? c : `#${c}`;
      const pct = (i / Math.max(colors.length - 1, 1)) * 100;
      return `${hex} ${pct}%`;
    })
    .join(", ");
  return `linear-gradient(135deg, ${stops})`;
}
