/**
 * Decides whether an account should switch from "finder" to "creative".
 *
 * Pure on purpose: no Firebase import, so it can be unit tested without an
 * env file. The caller (creative-role-server.ts) does the actual reads and
 * the transactional write.
 *
 * Returning null means "change nothing". That covers every role other than
 * a plain "finder", including "admin": this function must never touch an
 * admin account, and it never grants or removes "admin" either way.
 */
export function nextRole(
  currentRole: unknown,
  hasCreatorRecord: boolean,
): "creative" | null {
  if (currentRole !== "finder") return null;
  if (!hasCreatorRecord) return null;
  return "creative";
}
