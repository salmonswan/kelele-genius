export type InviteStatus = "waiting" | "used" | "cancelled";

export interface InviteRecord {
  status: InviteStatus;
  expiresAt: Date;
}

export type RefusalReason = "unknown" | "used" | "cancelled" | "expired";

export type RedeemDecision =
  | { kind: "grant" }
  | { kind: "already-granted" }
  | { kind: "refuse"; reason: RefusalReason };

// An account that already has a grant never spends another invite. That
// covers someone who used a code, left, and pasted it again later.
export function decideRedeem(
  invite: InviteRecord | null,
  hasGrant: boolean,
  now: Date,
): RedeemDecision {
  if (hasGrant) return { kind: "already-granted" };
  if (!invite) return { kind: "refuse", reason: "unknown" };
  if (invite.status === "used") return { kind: "refuse", reason: "used" };
  if (invite.status === "cancelled") return { kind: "refuse", reason: "cancelled" };
  if (invite.expiresAt.getTime() <= now.getTime()) {
    return { kind: "refuse", reason: "expired" };
  }
  return { kind: "grant" };
}

export type InviteDisplayState = "waiting" | "used" | "cancelled" | "expired";

// Expired is worked out, never stored, so it cannot drift from expiresAt.
export function displayState(invite: InviteRecord, now: Date): InviteDisplayState {
  if (invite.status !== "waiting") return invite.status;
  return invite.expiresAt.getTime() <= now.getTime() ? "expired" : "waiting";
}

export const REFUSAL_MESSAGES: Record<RefusalReason | "rate-limited", string> = {
  unknown: "That code is not one we sent. Check it against your email and try again.",
  used: "That code has already been used. Ask the person who invited you for a new one.",
  cancelled: "That code was cancelled. Ask the person who invited you for a new one.",
  expired: "That code has expired. Ask the person who invited you for a new one.",
  "rate-limited": "Too many tries. Wait a minute, then try again.",
};
