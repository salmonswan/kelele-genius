// Confirming that an account's email address belongs to the person. Pure.

/**
 * Whether two addresses are the same one. Used when an invite is redeemed:
 * the invite was emailed to one address, and reading that email is proof of
 * owning it, but only for an account that carries that same address.
 */
export function addressesMatch(a: unknown, b: unknown): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const x = a.trim().toLowerCase();
  const y = b.trim().toLowerCase();
  return x.length > 0 && x === y;
}

// One confirmation link a minute per account. Enough for someone whose first
// email went astray, too slow to be used to pester an address.
const RESEND_AFTER_MS = 60 * 1000;

export function mayResend(lastSentAt: Date | null, now: Date): boolean {
  return !lastSentAt || now.getTime() - lastSentAt.getTime() >= RESEND_AFTER_MS;
}
