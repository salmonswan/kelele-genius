// Staging sets INVITE_EMAIL_ALLOWLIST so testing can never email a real
// creator. Production leaves it unset, which allows every address.
export function isEmailAllowed(email: string, allowlistRaw: string | undefined): boolean {
  const list = (allowlistRaw ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length > 0);
  if (list.length === 0) return true;
  return list.includes(email.trim().toLowerCase());
}
