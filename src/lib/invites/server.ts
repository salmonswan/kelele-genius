import "server-only";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { normaliseInviteCode, INVITE_CODE_LENGTH } from "./code";
import { hashInviteCode } from "./hash";
import { decideRedeem, type InviteRecord, type RedeemDecision } from "./decide";

export const invitesCol = () => adminDb.collection("invites");
export const grantsCol = () => adminDb.collection("applyGrants");

export function toInviteRecord(data: FirebaseFirestore.DocumentData | undefined): InviteRecord | null {
  if (!data) return null;
  const status = data.status;
  const expiresAt = data.expiresAt instanceof Timestamp ? data.expiresAt.toDate() : null;
  if ((status !== "waiting" && status !== "used" && status !== "cancelled") || !expiresAt) {
    // A malformed invite is treated as unknown rather than as valid.
    return null;
  }
  return { status, expiresAt };
}

// The invite read, the grant read and both writes run in one transaction.
// If two people submit the same code at the same moment, Firestore runs
// them one after the other, so the second reads status "used" and is refused.
export async function redeemInvite(uid: string, rawCode: string): Promise<RedeemDecision> {
  const code = normaliseInviteCode(rawCode);
  if (code.length !== INVITE_CODE_LENGTH) {
    // Skip the database for input that cannot be a code, but still check
    // the grant, so a granted account is never told its code is wrong.
    const has = await hasApplyGrant(uid);
    return has ? { kind: "already-granted" } : { kind: "refuse", reason: "unknown" };
  }
  const inviteRef = invitesCol().doc(hashInviteCode(code));
  const grantRef = grantsCol().doc(uid);

  const decision = await adminDb.runTransaction(async (tx) => {
    const [inviteSnap, grantSnap] = await Promise.all([tx.get(inviteRef), tx.get(grantRef)]);
    const decided = decideRedeem(toInviteRecord(inviteSnap.data()), grantSnap.exists, new Date());
    if (decided.kind === "grant") {
      tx.update(inviteRef, { status: "used", usedBy: uid, usedAt: FieldValue.serverTimestamp() });
      tx.set(grantRef, { inviteId: inviteRef.id, grantedAt: FieldValue.serverTimestamp() });
    }
    return decided;
  });

  // The invite id is logged, never the code.
  console.log(
    `[invites] redeem uid=${uid} invite=${inviteRef.id.slice(0, 12)} outcome=${
      decision.kind === "refuse" ? `refuse:${decision.reason}` : decision.kind
    }`,
  );
  return decision;
}

export async function hasApplyGrant(uid: string): Promise<boolean> {
  return (await grantsCol().doc(uid).get()).exists;
}
