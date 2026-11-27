// When the sign-in popup should open by itself for a visitor.

export const TIMED_PROMPT_MS = 30_000;

export interface TimedPromptState {
  now: number;
  /** When the visitor first reached the gallery in this visit. */
  reachedAt: number | null;
  /** The visitor already saw a sign-in popup this visit. */
  done: boolean;
  signedIn: boolean;
  authLoading: boolean;
  popupOpen: boolean;
  pathname: string;
}

/** Milliseconds to wait before opening, or null for "do not schedule". */
export function timedPromptDelay(s: TimedPromptState): number | null {
  if (s.authLoading || s.signedIn || s.done || s.popupOpen) return null;
  if (s.reachedAt === null) return null;
  if (s.pathname !== "/" && !s.pathname.startsWith("/profile/")) return null;
  return Math.max(0, s.reachedAt + TIMED_PROMPT_MS - s.now);
}
