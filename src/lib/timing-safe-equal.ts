import { createHash, timingSafeEqual } from "node:crypto";

// Comparing two secrets with === leaks how much of the secret a caller already
// has, through how long the comparison takes before it gives up.
//
// timingSafeEqual needs two buffers of equal length and throws otherwise, and a
// length check of our own would leak the length. Hashing both sides first gives
// two 32 byte buffers whatever went in, so there is nothing to check and
// nothing to leak.
export function timingSafeEqualString(a: string, b: string): boolean {
  const left = createHash("sha256").update(a).digest();
  const right = createHash("sha256").update(b).digest();
  return timingSafeEqual(left, right);
}
