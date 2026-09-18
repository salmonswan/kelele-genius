// No 0, O, 1, I or L. A creator types this from an email, often on a phone,
// and those are the characters people misread.
export const INVITE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const INVITE_CODE_LENGTH = 8;
export const INVITE_LIFETIME_DAYS = 30;

// Anything outside the alphabet is dropped, so "klx7-m4qp", "KLX7 M4QP" and
// a pasted code with a trailing space all reach the same hash.
export function normaliseInviteCode(input: string): string {
  return input
    .toUpperCase()
    .split("")
    .filter((ch) => INVITE_ALPHABET.includes(ch))
    .join("");
}

export function formatInviteCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}
