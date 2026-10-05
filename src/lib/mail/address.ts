import "server-only";
import { adminAuth } from "@/lib/firebase/admin";

/**
 * Where the app writes to an applicant: the address on their own account.
 *
 * Not the email in their contact details. That one is for clients, it can
 * be anything the creator types, and nobody confirms it. The account's
 * address is the one that gets confirmed before a first application, so it
 * is the one a decision can safely be sent to.
 *
 * An old record with no account behind it falls back to the contact email,
 * which is all there is.
 */
export async function applicantAddress(
  userId: unknown,
  contactEmail: unknown,
): Promise<string> {
  if (typeof userId === "string" && userId) {
    try {
      const account = await adminAuth.getUser(userId);
      if (account.email) return account.email.trim();
    } catch (err) {
      console.error(`[mail] could not read the account for uid=${userId}`, err instanceof Error ? err.message : err);
    }
  }
  return typeof contactEmail === "string" ? contactEmail.trim() : "";
}
