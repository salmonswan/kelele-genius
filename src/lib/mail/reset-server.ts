import "server-only";
import { Timestamp } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { mayResend, ownResetLink } from "./confirm";
import { firstNameOf } from "./once";
import { sendMail } from "./send";
import { loadTemplate } from "./templates-server";
import { renderEmail } from "./template";

/**
 * Emails a link that lets the account holder choose a new password.
 *
 * The caller is not signed in and could be anybody, so this never says
 * what happened. Whether or not an account uses the address, and whether or
 * not the send worked, the person sees the same reply. Otherwise the form
 * would tell a stranger who has an account here. What did happen goes to
 * the log, keyed by uid, never by address.
 */
export async function sendResetLink(email: string): Promise<void> {
  let uid: string;
  let name: string;
  let address: string;
  try {
    const account = await adminAuth.getUserByEmail(email);
    if (account.disabled || !account.email) {
      console.log(`[reset] uid=${account.uid} skipped: ${account.disabled ? "turned off" : "no address"}`);
      return;
    }
    uid = account.uid;
    name = account.displayName ?? "";
    address = account.email;
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "auth/user-not-found") {
      console.log("[reset] no account uses that address");
      return;
    }
    console.error("[reset] account lookup failed", err instanceof Error ? err.message : err);
    return;
  }

  // One link a minute per account, so the form cannot be used to flood
  // somebody's inbox.
  const ref = adminDb.collection("mailLog").doc(`${uid}_password_reset`);
  const last = (await ref.get()).data();
  const lastAt = last?.at instanceof Timestamp ? last.at.toDate() : null;
  if (!mayResend(lastAt, new Date())) {
    console.log(`[reset] uid=${uid} skipped: a link went out less than a minute ago`);
    return;
  }

  const site = (process.env.SITE_URL ?? "").replace(/\/+$/, "");
  try {
    // No return address is passed, for the same reason as the confirm link:
    // Firebase refuses one that is not on its console list.
    const link = ownResetLink(await adminAuth.generatePasswordResetLink(address), site);
    if (!link) throw new Error("Firebase returned a link with no code in it");
    const template = await loadTemplate("password_reset");
    const rendered = renderEmail(template, { name, first_name: firstNameOf(name), link, site_url: site });
    // Not waiting for Azure to hand the email on keeps this reply about as
    // quick as the one for an address with no account.
    await sendMail({ to: address, content: rendered, wait: false });
    await ref.set({ key: "password_reset", status: "sent", at: Timestamp.now(), sentBy: null, creatorId: null });
    console.log(`[reset] link sent uid=${uid}`);
  } catch (err) {
    console.error(`[reset] link failed uid=${uid}: ${err instanceof Error ? err.message : String(err)}`);
  }
}
