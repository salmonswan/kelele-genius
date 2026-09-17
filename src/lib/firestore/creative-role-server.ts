import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import { nextRole } from "@/lib/apply/creative-role";

export type PromoteOutcome = "promoted" | "unchanged" | "no-record" | "no-user";

export interface PromoteResult {
  outcome: PromoteOutcome;
  role: string | null;
}

/**
 * Switches an account from "finder" to "creative" once it has a creator
 * record, so the applicant sees their own application status instead of
 * the finder dashboard. Called right after a new application is submitted,
 * and again on every sign-in as a self-heal for anyone whose switch failed
 * at submit time.
 *
 * The role read and write happen inside one transaction so a concurrent
 * change to the same user document (an admin setting the role, for
 * example) cannot be overwritten by a stale read.
 */
export async function promoteToCreativeIfApplied(
  uid: string,
): Promise<PromoteResult> {
  const creatorQuery = await adminDb
    .collection("creators")
    .where("userId", "==", uid)
    .limit(1)
    .get();
  const hasCreatorRecord = !creatorQuery.empty;

  const userRef = adminDb.collection("users").doc(uid);

  const result = await adminDb.runTransaction(async (tx) => {
    const userSnap = await tx.get(userRef);
    if (!userSnap.exists) {
      return { outcome: "no-user" as const, role: null };
    }

    const currentRole = userSnap.data()?.role;
    const role = typeof currentRole === "string" ? currentRole : null;

    // No application on file is a refusal (the route reports it as a 403),
    // regardless of what the account's current role happens to be.
    if (!hasCreatorRecord) {
      return { outcome: "no-record" as const, role };
    }

    const decided = nextRole(currentRole, hasCreatorRecord);
    if (decided === null) {
      return { outcome: "unchanged" as const, role };
    }

    tx.update(userRef, { role: decided });
    return { outcome: "promoted" as const, role: decided };
  });

  console.log(
    `[creative-role] uid=${uid} outcome=${result.outcome} role=${result.role ?? "null"}`,
  );
  return result;
}
