// Field names follow Directus, which uses snake_case, rather than being
// renamed on the way in. One spelling from the database to the page means
// there is no mapping layer to fall out of step.

export interface AboutPage {
  heading: string | null;
  // WYSIWYG fields arrive as HTML and are sanitised at render, never here.
  intro: string | null;
  // Null when no picture is set, or when the file it pointed at was deleted.
  team_image: { id: string; width: number | null; height: number | null } | null;
  team_image_alt: string | null;
}

export interface FaqEntry {
  id: string;
  question: string;
  answer: string;
}

export interface TeamMember {
  id: string;
  name: string;
  initials: string;
  role?: string | null;
}

export interface PostListItem {
  id: string;
  title: string;
  slug: string;
  excerpt?: string | null;
  published_at?: string | null;
  author_name?: string | null;
  // The id of a file in Directus, not a URL. assetUrl() in src/cms/env.ts
  // turns it into one.
  cover_image?: string | null;
  cover_image_alt?: string | null;
}

export interface Post extends PostListItem {
  body?: string | null;
}

// What the About page needs, gathered from its three reads.
export interface AboutContent {
  page: AboutPage | null;
  faqs: FaqEntry[];
  team: TeamMember[];
}
