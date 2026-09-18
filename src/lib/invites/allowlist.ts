// Fails closed. An unset or empty allow list refuses every address, so a
// missing INVITE_EMAIL_ALLOWLIST on staging can never fall back to
// "allow everyone". Production sets it to "*" on purpose to allow all.
export function isEmailAllowed(email: string, allowlistRaw: string | undefined): boolean {
  const raw = (allowlistRaw ?? "").trim();
  if (raw.length === 0) return false;
  if (raw === "*") return true;
  const list = raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length > 0);
  return list.includes(email.trim().toLowerCase());
}

export const ALLOWLIST_UNSET_MESSAGE =
  "INVITE_EMAIL_ALLOWLIST is not set on this server, so no invite can be sent. " +
  "Set it to * on production, or to test addresses on staging.";
