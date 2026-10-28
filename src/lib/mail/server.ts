import "server-only";
import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { applicantAddress } from "./address";
import { claimDecision, firstNameOf } from "./once";
import { sendMail } from "./send";
import { loadTemplate } from "./templates-server";
import { renderEmail, type TemplateKey, type TemplateVars } from "./template";

export type SendOnceResult = "sent" | "already" | "no-address" | "failed";

function siteUrl(): string {
  return (process.env.SITE_URL ?? "").replace(/\/+$/, "");
}

/**
 * Sends one of the emails that go out by themselves, at most once for a
 * creator. The log entry is claimed inside a transaction before anything is
 * sent, so a double click or a retried request finds the claim and stops.
 *
 * Never throws. An email is a side effect of something a person did, and
 * its failure must not undo or fail that.
 */
export async function sendOnce(
  creatorId: string,
  key: TemplateKey,
  to: string,
  vars: TemplateVars,
): Promise<SendOnceResult> {
  if (!to.trim()) {
    console.warn(`[mail] ${key} for creator=${creatorId} has no address to go to`);
    return "no-address";
  }
  const ref = adminDb.collection("mailLog").doc(`${creatorId}_${key}`);
  const now = new Date();
  try {
    const claimed = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const data = snap.data();
      const at = data?.at instanceof Timestamp ? data.at.toDate() : new Date(0);
      const decision = claimDecision(
        snap.exists ? { status: String(data?.status ?? ""), at } : null,
        now,
      );
      if (decision === "skip") return false;
      // No address in the log: it is a record of what was sent, not a
      // second place where contact details live.
      tx.set(ref, { creatorId, key, status: "sending", at: Timestamp.fromDate(now), sentBy: null });
      return true;
    });
    if (!claimed) {
      console.log(`[mail] ${key} for creator=${creatorId} already sent or being sent`);
      return "already";
    }
  } catch (err) {
    console.error(`[mail] could not claim ${key} for creator=${creatorId}`, err);
    return "failed";
  }

  try {
    const template = await loadTemplate(key);
    const rendered = renderEmail(template, vars);
    if (rendered.unknown.length > 0) {
      console.warn(`[mail] template ${key} has placeholders the app cannot fill: ${rendered.unknown.join(", ")}`);
    }
    const { id } = await sendMail({ to, content: rendered, wait: false });
    await ref.update({ status: "sent", at: Timestamp.now(), messageId: id });
    console.log(`[mail] ${key} sent for creator=${creatorId}`);
    return "sent";
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    console.error(`[mail] ${key} failed for creator=${creatorId}: ${reason}`);
    await ref
      .update({ status: "failed", at: Timestamp.now(), reason: reason.slice(0, 300) })
      .catch((e) => console.error(`[mail] could not record the failure of ${key} for creator=${creatorId}`, e));
    return "failed";
  }
}

/**
 * "We have received your application", for the account's own pending
 * application. Sent to the address on the account.
 */
export async function sendReceived(uid: string): Promise<SendOnceResult | "no-application"> {
  const found = await adminDb.collection("creators").where("userId", "==", uid).limit(1).get();
  const doc = found.docs[0];
  if (!doc) return "no-application";
  const creator = doc.data();
  // Only for an application still waiting. A person who was decided long
  // ago must not be told their application has just arrived.
  if (creator.status !== "pending") return "no-application";
  const contact = (await doc.ref.collection("contact").doc("current").get()).data();
  const to = await applicantAddress(uid, contact?.email);
  const name = typeof creator.name === "string" ? creator.name : "";
  const skill = typeof creator.primarySkill === "string" && creator.primarySkill ? creator.primarySkill : "creative";
  return sendOnce(doc.id, "received", to, {
    name,
    first_name: firstNameOf(name),
    skill,
    site_url: siteUrl(),
    dashboard_url: `${siteUrl()}/dashboard`,
  });
}
