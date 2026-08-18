import type { PortableTextBlock } from "@portabletext/react";

export interface SanityImage {
  _type: "image";
  asset?: { _ref: string; _type: "reference" };
  alt?: string;
  hotspot?: { x: number; y: number; height: number; width: number };
}

export interface PostListItem {
  _id: string;
  title: string;
  slug: string;
  excerpt?: string;
  publishedAt?: string;
  authorName?: string;
  coverImage?: SanityImage;
}

export interface Post extends PostListItem {
  body?: PortableTextBlock[];
}

export interface FaqEntry {
  _id: string;
  question: string;
  answer: PortableTextBlock[];
}

export interface TeamMember {
  _id: string;
  name: string;
  initials: string;
  role?: string;
}

export interface AboutContent {
  heading: string | null;
  intro: PortableTextBlock[] | null;
  faqs: FaqEntry[];
  team: TeamMember[];
}
