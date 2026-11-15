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

/**
 * The link the person is sent. Firebase makes a link to a page of its own,
 * and would only return to this site afterwards if the site's address were
 * on a list kept in the Firebase console. That list is one more setting to
 * get wrong per environment, and it was wrong on staging. So only the
 * one-time code is taken from Firebase's link, and the link sent points at
 * this site's own /confirm page, which hands the code back to Firebase.
 */
export function ownConfirmLink(firebaseLink: string, siteUrl: string): string | null {
  return ownActionLink(firebaseLink, siteUrl, "/confirm");
}

/** The same, for a password reset: the link lands on this site's /reset page. */
export function ownResetLink(firebaseLink: string, siteUrl: string): string | null {
  return ownActionLink(firebaseLink, siteUrl, "/reset");
}

function ownActionLink(firebaseLink: string, siteUrl: string, path: string): string | null {
  let code: string | null;
  try {
    code = new URL(firebaseLink).searchParams.get("oobCode");
  } catch {
    return null;
  }
  if (!code) return null;
  return `${siteUrl.replace(/\/+$/, "")}${path}?code=${encodeURIComponent(code)}`;
}
