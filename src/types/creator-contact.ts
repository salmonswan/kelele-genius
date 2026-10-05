import type { Creator, ExternalLink } from "./creator";

// How to reach a creator, and where else to find them. Members only: a
// visitor with no account must not read any of it.
//
// These live at creators/{id}/contact/current, NOT on the creator document.
// Firestore hands out a whole document or none of it, and the public
// directory reads every listed creator's document without signing in. So
// anything on that document is public, whatever the screen chooses to show.
// Do not put these fields back on the creator document.
export interface CreatorContact {
  email: string;
  phone: string;
  whatsapp: string;
  website: string;
  behance: string;
  instagram: string;
  youtube: string;
  linkedin: string;
  portfolioOther: string;
  externalLinks: ExternalLink[];
}

export const CONTACT_FIELDS = [
  "email",
  "phone",
  "whatsapp",
  "website",
  "behance",
  "instagram",
  "youtube",
  "linkedin",
  "portfolioOther",
  "externalLinks",
] as const satisfies readonly (keyof CreatorContact)[];

export const EMPTY_CONTACT: CreatorContact = {
  email: "",
  phone: "",
  whatsapp: "",
  website: "",
  behance: "",
  instagram: "",
  youtube: "",
  linkedin: "",
  portfolioOther: "",
  externalLinks: [],
};

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function linkFromMap(m: unknown): ExternalLink {
  const x = (m && typeof m === "object" ? m : {}) as Record<string, unknown>;
  return { label: str(x.label), url: str(x.url) };
}

export function contactFromMap(data: Record<string, unknown>): CreatorContact {
  return {
    email: str(data.email),
    phone: str(data.phone),
    whatsapp: str(data.whatsapp),
    website: str(data.website),
    behance: str(data.behance),
    instagram: str(data.instagram),
    youtube: str(data.youtube),
    linkedin: str(data.linkedin),
    portfolioOther: str(data.portfolioOther),
    externalLinks: Array.isArray(data.externalLinks)
      ? data.externalLinks.map(linkFromMap)
      : [],
  };
}

// The details a creator object is carrying. For a record that has not been
// moved yet these come straight off the creator document.
export function contactFromCreator(c: CreatorContact): CreatorContact {
  return {
    email: c.email,
    phone: c.phone,
    whatsapp: c.whatsapp,
    website: c.website,
    behance: c.behance,
    instagram: c.instagram,
    youtube: c.youtube,
    linkedin: c.linkedin,
    portfolioOther: c.portfolioOther,
    externalLinks: c.externalLinks.map((l) => ({ label: l.label, url: l.url })),
  };
}

export function hasAnyContact(c: CreatorContact): boolean {
  return CONTACT_FIELDS.some((f) =>
    f === "externalLinks" ? c.externalLinks.length > 0 : c[f].trim().length > 0,
  );
}

/**
 * A creator with their contact details filled in, for someone allowed to
 * see them: the owner, a reviewer, an admin, or a signed-in member looking
 * at a public profile. With no private record (a creator not moved yet) the
 * creator's own fields stand.
 */
export function withContact<T extends CreatorContact>(
  creator: T,
  contact: CreatorContact | null,
): T {
  return contact ? { ...creator, ...contact } : creator;
}

// The shape of a creator with the contact details emptied out.
export function withoutContact<T extends Pick<Creator, (typeof CONTACT_FIELDS)[number]>>(
  creator: T,
): T {
  return { ...creator, ...EMPTY_CONTACT, externalLinks: [] };
}
