import "server-only";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { normaliseInviteCode, INVITE_CODE_LENGTH, formatInviteCode, INVITE_LIFETIME_DAYS } from "./code";
import { hashInviteCode, generateInviteCode } from "./hash";
import { decideRedeem, type InviteRecord, type RedeemDecision, type RefusalReason } from "./decide";
import { isEmailAllowed, ALLOWLIST_UNSET_MESSAGE } from "./allowlist";
import { inviteEmailContent } from "./email-content";
import { sendInviteEmail } from "./send-email";
import { confirmIfInvited } from "@/lib/mail/confirm-server";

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

  // The address the invite was emailed to, read with the invite.
  let invitedEmail: unknown = null;
  const decision = await adminDb.runTransaction(async (tx) => {
    const [inviteSnap, grantSnap] = await Promise.all([tx.get(inviteRef), tx.get(grantRef)]);
    invitedEmail = inviteSnap.data()?.email ?? null;
    const decided = decideRedeem(toInviteRecord(inviteSnap.data()), grantSnap.exists, new Date());
    if (decided.kind === "grant") {
      tx.update(inviteRef, { status: "used", usedBy: uid, usedAt: FieldValue.serverTimestamp() });
      tx.set(grantRef, { inviteId: inviteRef.id, grantedAt: FieldValue.serverTimestamp() });
    }
    return decided;
  });

  // Having the code proves the person read the inbox it was sent to. When
  // their account carries that same address, the address is confirmed here
  // and they are asked for nothing more. With a different address the code
  // still works, and they confirm their own address by a link before they
  // can submit.
  if (decision.kind === "grant") await confirmIfInvited(uid, invitedEmail);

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

// Reads only, never writes. Lets a visitor with no account yet find out a
// code is good before they create one. Runs decideRedeem the same way
// redeemInvite does, with hasGrant fixed to false since there is no signed
// in account to hold a grant, so the two never disagree about a code.
export async function checkInvite(rawCode: string): Promise<{ ok: true } | { ok: false; reason: RefusalReason }> {
  const code = normaliseInviteCode(rawCode);
  if (code.length !== INVITE_CODE_LENGTH) {
    return { ok: false, reason: "unknown" };
  }
  const snap = await invitesCol().doc(hashInviteCode(code)).get();
  const decision = decideRedeem(toInviteRecord(snap.data()), false, new Date());
  if (decision.kind === "refuse") {
    return { ok: false, reason: decision.reason };
  }
  return { ok: true };
}

export class InviteRefusedError extends Error {}

// Thrown only after the email has already gone out. The admin must not be
// told nothing was saved, because a resend would give the creator a second,
// working code while the first email still points at one that will refuse.
export class InviteSentButNotSavedError extends Error {
  constructor(public readonly inviteId: string, cause: unknown) {
    super(
      "The email went out, but the invite could not be saved, so its code will not work. " +
        "Send a new invite and tell the creator to use the newer email.",
      { cause },
    );
  }
}

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function createAndSendInvite(
  rawEmail: string,
  adminUid: string,
): Promise<{ id: string; code: string }> {
  const email = rawEmail.trim().toLowerCase();
  if (!EMAIL_SHAPE.test(email)) {
    throw new InviteRefusedError("That does not look like an email address.");
  }
  const allowlistRaw = process.env.INVITE_EMAIL_ALLOWLIST;
  if (!isEmailAllowed(email, allowlistRaw)) {
    if (!allowlistRaw || allowlistRaw.trim().length === 0) {
      throw new InviteRefusedError(ALLOWLIST_UNSET_MESSAGE);
    }
    throw new InviteRefusedError(
      "This site only sends invites to test addresses. Add the address to INVITE_EMAIL_ALLOWLIST first.",
    );
  }
  const siteUrl = process.env.SITE_URL;
  if (!siteUrl) {
    throw new Error("SITE_URL is not set, so the invite link cannot be built.");
  }

  const code = generateInviteCode();
  const id = hashInviteCode(code);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + INVITE_LIFETIME_DAYS * 24 * 60 * 60 * 1000);

  // Send first, write second. A failed send throws before anything is saved.
  await sendInviteEmail(email, inviteEmailContent({ code, siteUrl, expiresAt }));

  // create() fails if the id exists. A collision needs two equal random codes
  // out of about 850 billion, and failing loudly is still right if it happens.
  // The email already went out at this point, so a failure here is reported
  // differently than one before the send.
  try {
    await invitesCol().doc(id).create({
      email,
      createdBy: adminUid,
      createdAt: Timestamp.fromDate(now),
      expiresAt: Timestamp.fromDate(expiresAt),
      status: "waiting",
      usedBy: null,
      usedAt: null,
    });
  } catch (error) {
    console.error(`[invites] sent but not saved invite=${id.slice(0, 12)} by=${adminUid}`, error);
    throw new InviteSentButNotSavedError(id, error);
  }
  console.log(`[invites] sent invite=${id.slice(0, 12)} by=${adminUid}`);
  return { id, code: formatInviteCode(code) };
}

// Conditional on the stored status, inside a transaction, so a cancel can
// never overwrite a redeem that landed a moment earlier.
export async function cancelInvite(id: string): Promise<"cancelled" | "not-waiting" | "missing"> {
  const ref = invitesCol().doc(id);
  return adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return "missing";
    if (snap.data()?.status !== "waiting") return "not-waiting";
    tx.update(ref, { status: "cancelled", cancelledAt: FieldValue.serverTimestamp() });
    return "cancelled";
  });
}

export async function inviteEmailFor(id: string): Promise<string | null> {
  const snap = await invitesCol().doc(id).get();
  const email = snap.data()?.email;
  return typeof email === "string" ? email : null;
}
