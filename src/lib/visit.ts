// What this browser tab remembers about the current visit. A visit lasts
// until the tab is closed, so this uses sessionStorage. Storage can throw
// (private browsing, blocked site data), so every read falls back to
// "not yet" and every write is allowed to fail quietly.

type Store = Pick<Storage, "getItem" | "setItem">;

const EXPLORED = "genius.explored";
const GALLERY_REACHED_AT = "genius.galleryReachedAt";
const TIMED_PROMPT_DONE = "genius.timedPromptDone";
const STALE_COOKIE_CLEARED = "genius.staleCookieCleared";

function session(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

function read(key: string, store?: Store): string | null {
  try {
    return (store ?? session())?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(key: string, value: string, store?: Store): void {
  try {
    (store ?? session())?.setItem(key, value);
  } catch {
    // The visit simply will not be remembered.
  }
}

export function hasExplored(store?: Store): boolean {
  return read(EXPLORED, store) === "1";
}

export function markExplored(store?: Store): void {
  write(EXPLORED, "1", store);
}

export function galleryReachedAt(store?: Store): number | null {
  const v = read(GALLERY_REACHED_AT, store);
  if (v === null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Writes only the first time in a visit. */
export function markGalleryReached(now: number, store?: Store): void {
  if (galleryReachedAt(store) !== null) return;
  write(GALLERY_REACHED_AT, String(now), store);
}

export function isTimedPromptDone(store?: Store): boolean {
  return read(TIMED_PROMPT_DONE, store) === "1";
}

export function markTimedPromptDone(store?: Store): void {
  write(TIMED_PROMPT_DONE, "1", store);
}

export function isStaleCookieCleared(store?: Store): boolean {
  return read(STALE_COOKIE_CLEARED, store) === "1";
}

export function markStaleCookieCleared(store?: Store): void {
  write(STALE_COOKIE_CLEARED, "1", store);
}

/**
 * Called on every sign-in. The cookie clear runs once per signed-out spell,
 * not once per visit: a person who signs in and later finds themselves
 * signed out (token expired, another tab signed out) may hold a stale
 * cookie again, and it must be cleared again.
 */
export function forgetStaleCookieCleared(store?: Store): void {
  write(STALE_COOKIE_CLEARED, "0", store);
}
