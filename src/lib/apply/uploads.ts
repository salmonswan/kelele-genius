import type { ApplyForm, GalleryEntry, ImageEntry, ProjectEntry } from "./schema";

// Pictures are uploaded as soon as they are picked, not at submit time, so a
// person is not left watching a spinner for twenty seconds at the end. That
// means an upload is in the air while they carry on filling the form, and by
// the time it lands its slot may have moved, been replaced, or been removed.
//
// So a slot does not hold its own upload. Each one carries a token, the
// wizard holds what is happening to each token, and these functions put a
// finished upload back where it belongs by token rather than by position.

export type UploadState =
  | { state: "uploading" }
  | { state: "failed"; message: string };

export type UploadRegistry = Record<string, UploadState>;

let counter = 0;

// Unique within one filling-in of the form, which is all this has to be: a
// token never leaves the browser and never reaches the database.
export function newUploadToken(): string {
  counter += 1;
  return `u${counter}`;
}

function entryTokens(entries: ImageEntry[]): string[] {
  return entries.map((e) => e.token).filter((t): t is string => t !== null);
}

// Every token the form still points at. A token in the registry that is NOT
// here belongs to a picture the person has since removed, and its result is
// dropped when it lands.
export function tokensInUse(form: ApplyForm): string[] {
  return [
    ...(form.photoToken ? [form.photoToken] : []),
    ...entryTokens(form.heroImages),
    ...entryTokens(form.gallery),
    ...form.projects.flatMap((p) => entryTokens(p.images)),
  ];
}

// How many of the form's pictures are still going up, and how many failed.
// Counted through the form rather than straight off the registry so that a
// picture removed mid-upload stops counting the moment it is removed.
export function uploadSummary(
  form: ApplyForm,
  registry: UploadRegistry,
): { uploading: number; failed: number } {
  let uploading = 0;
  let failed = 0;
  for (const token of tokensInUse(form)) {
    const at = registry[token];
    if (at?.state === "uploading") uploading += 1;
    else if (at?.state === "failed") failed += 1;
  }
  return { uploading, failed };
}

function placeInEntries(
  entries: ImageEntry[],
  token: string,
  url: string,
): ImageEntry[] | null {
  const i = entries.findIndex((e) => e.token === token);
  if (i === -1) return null;
  const next = entries.slice();
  next[i] = { ...next[i], uploadedUrl: url, token: null };
  return next;
}

/**
 * Where a finished upload belongs, as a patch for the form.
 *
 * Returns null when nothing in the form carries that token any more, which
 * happens whenever the picture was removed or replaced while its upload was
 * still in the air. Dropping the result is the point: writing it back would
 * resurrect a picture the person had already taken out.
 */
export function placeUploadedUrl(
  form: ApplyForm,
  token: string,
  url: string,
): Partial<ApplyForm> | null {
  if (form.photoToken === token) {
    return { photoUrl: url, photoToken: null };
  }

  const heroImages = placeInEntries(form.heroImages, token, url);
  if (heroImages) return { heroImages };

  const gallery = placeInEntries(form.gallery, token, url);
  if (gallery) return { gallery: gallery as GalleryEntry[] };

  for (let i = 0; i < form.projects.length; i++) {
    const images = placeInEntries(form.projects[i].images, token, url);
    if (!images) continue;
    const projects: ProjectEntry[] = form.projects.slice();
    projects[i] = { ...projects[i], images };
    return { projects };
  }

  return null;
}
