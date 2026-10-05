import "server-only";
import { Timestamp } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { addressesMatch, mayResend, ownConfirmLink } from "./confirm";
import { firstNameOf } from "./once";
import { EmailNotConfiguredError, MailRefusedError, sendMail } from "./send";
import { loadTemplate } from "./templates-server";
import { renderEmail } from "./template";

/**
 * Marks an account's address as confirmed when it is the address an invite
 * was sent to. The person could only have the code by reading that inbox.
 * Never throws: an invite that was redeemed stays redeemed, and the person
 * can still confirm by link.
 */
export async function confirmIfInvited(uid: string, invitedEmail: unknown): Promise<boolean> {
  try {
    const account = await adminAuth.getUser(uid);
    if (account.emailVerified) return true;
    if (!addressesMatch(account.email, invitedEmail)) return false;
    await adminAuth.updateUser(uid, { emailVerified: true });
    console.log(`[confirm] uid=${uid} confirmed by invite`);
    return true;
  } catch (err) {
    console.error(`[confirm] could not confirm uid=${uid} by invite`, err instanceof Error ? err.message : err);
    return false;
  }
}

export type LinkResult =
  | { ok: true; already: boolean }
  | { ok: false; status: 409 | 429 | 502; error: string };

/** Emails the account a link that confirms its address. */
export async function sendConfirmLink(uid: string): Promise<LinkResult> {
  const account = await adminAuth.getUser(uid);
  if (account.emailVerified) return { ok: true, already: true };
  if (!account.email) {
    return { ok: false, status: 409, error: "This account has no email address to confirm." };
  }

  const ref = adminDb.collection("mailLog").doc(`${uid}_confirm_address`);
  const last = (await ref.get()).data();
  const lastAt = last?.at instanceof Timestamp ? last.at.toDate() : null;
  if (!mayResend(lastAt, new Date())) {
    return { ok: false, status: 429, error: "We sent you a link a moment ago. Check your inbox, and try again in a minute if it has not come." };
  }

  const site = (process.env.SITE_URL ?? "").replace(/\/+$/, "");
  try {
    // No return address is passed. Firebase would refuse one that is not on
    // its list of allowed domains, and the link goes to this site anyway.
    const link = ownConfirmLink(await adminAuth.generateEmailVerificationLink(account.email), site);
    if (!link) throw new Error("Firebase returned a link with no code in it");
    const template = await loadTemplate("confirm_address");
    const name = account.displayName ?? "";
    const rendered = renderEmail(template, { name, first_name: firstNameOf(name), link, site_url: site });
    await sendMail({ to: account.email, content: rendered });
    await ref.set({ key: "confirm_address", status: "sent", at: Timestamp.now(), sentBy: null, creatorId: null });
    console.log(`[confirm] link sent uid=${uid}`);
    return { ok: true, already: false };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    console.error(`[confirm] link failed uid=${uid}: ${reason}`);
    if (err instanceof MailRefusedError) {
      return { ok: false, status: 409, error: "This site only sends email to its test addresses, and yours is not one of them." };
    }
    if (err instanceof EmailNotConfiguredError) {
      return { ok: false, status: 502, error: "Email is not set up on this server, so the link could not be sent." };
    }
    return { ok: false, status: 502, error: "The link could not be sent. Please try again." };
  }
}
