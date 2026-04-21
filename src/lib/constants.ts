import type { Specialty } from "@/types/creator";

export const disciplineSpecifications: Record<string, string[]> = {
  Photographer: ["for event", "for nature", "for studio"],
  Cinematographer: ["for Documentary"],
  "Video Editor": [],
  "2D Animator": [],
  "3D Artist": [
    "for Modelling",
    "for Rigging",
    "for Architecture",
    "for Animation",
    "for Products",
  ],
  "Motion Designer": ["for Animation", "for VFX", "for Live-Events"],
  "Graphic Designer": ["for Branding", "for Print", "for online"],
  Illustrator: [
    "for Character Design",
    "for Storyboarding",
    "for Concept Art",
    "for Comics",
  ],
  "Set Designer": [],
  "Audio Producer": ["for Composing", "for Sounddesign"],
  Director: ["for Film", "for Animation", "for Documentary"],
  "Film Producer": ["for Animation", "for Events"],
  Writer: ["for Screen", "for Comics"],
  "AI Specialist": [],
  Actor: [],
  Scenography: [],
};

export const skillsList = Object.keys(disciplineSpecifications);

export const softwareList = [
  "Adobe Photoshop",
  "Adobe Lightroom",
  "Adobe Premiere Pro",
  "DaVinci Resolve",
  "Final Cut Pro",
  "Capcut",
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
