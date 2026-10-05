import "server-only";
import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { applicantAddress } from "./address";
import { checkOutgoing, longDate, type DecisionKind } from "./decision";
import { firstNameOf } from "./once";
import { MailRefusedError, EmailNotConfiguredError, sendMail } from "./send";
import { loadTemplate } from "./templates-server";
import { renderEmail } from "./template";

export type DecisionResult<T> =
  | ({ ok: true } & T)
  | { ok: false; status: 400 | 404 | 409 | 502; error: string };

function siteUrl(): string {
  return (process.env.SITE_URL ?? "").replace(/\/+$/, "");
}

// The creator, the address the email goes to, and the refusals that apply to
// both the preview and the send.
async function target(adminUid: string, creatorId: string) {
  const ref = adminDb.collection("creators").doc(creatorId);
  const [snap, contactSnap, reviewSnap] = await Promise.all([
    ref.get(),
    ref.collection("contact").doc("current").get(),
    ref.collection("review").doc("current").get(),
  ]);
  if (!snap.exists) {
    return { ok: false as const, status: 404 as const, error: "That application no longer exists." };
  }
  const creator = snap.data() ?? {};
  // Nobody decides their own application, and nobody writes its letter.
  if (creator.userId === adminUid) {
    return { ok: false as const, status: 409 as const, error: "This is your own application. Someone else has to write to you about it." };
  }
  const to = await applicantAddress(creator.userId, contactSnap.data()?.email);
  if (!to) {
    return { ok: false as const, status: 409 as const, error: "This applicant has no email address on file, so there is nowhere to send it." };
  }
  return { ok: true as const, creator, to, review: reviewSnap.data() ?? {} };
}

/** The email as it would go, with the placeholders filled, for the admin to read and edit. */
export async function previewDecision(
  adminUid: string,
  creatorId: string,
  kind: DecisionKind,
  feedback: string,
): Promise<DecisionResult<{ to: string; subject: string; body: string; unknown: string[] }>> {
  const t = await target(adminUid, creatorId);
  if (!t.ok) return t;
  const name = typeof t.creator.name === "string" ? t.creator.name : "";
  const template = await loadTemplate(kind);
  const rendered = renderEmail(template, {
    name,
    first_name: firstNameOf(name),
    skill: typeof t.creator.primarySkill === "string" && t.creator.primarySkill ? t.creator.primarySkill : "creative",
    site_url: siteUrl(),
    dashboard_url: `${siteUrl()}/dashboard`,
    reapply_date: longDate(typeof t.review.reapplyAfter === "string" ? t.review.reapplyAfter : ""),
    feedback,
    link: `${siteUrl()}/dashboard`,
  });
  // An empty feedback line leaves a gap of blank lines. Close it up, so the
  // admin does not have to tidy every email that has no feedback.
  const body = rendered.plainText.replace(/\n{3,}/g, "\n\n").trim();
  return { ok: true, to: t.to, subject: rendered.subject, body, unknown: rendered.unknown };
}

/**
 * Sends the text the admin read and approved. Recorded in mailLog with who
 * sent it. A decision can be written to more than once, so each send is its
 * own entry.
 */
export async function sendDecision(
  adminUid: string,
  creatorId: string,
  kind: DecisionKind,
  subject: string,
  body: string,
): Promise<DecisionResult<{ sentAt: string }>> {
  const problems = checkOutgoing(subject, body);
  if (problems.length > 0) return { ok: false, status: 400, error: problems.join(" ") };
  const t = await target(adminUid, creatorId);
  if (!t.ok) return t;

  // The body is final text. Rendering it with no values only builds the HTML
  // form: checkOutgoing has already refused any placeholder left in it.
  const content = renderEmail({ subject, body }, {});
  const log = adminDb.collection("mailLog").doc();
  const base = { creatorId, key: kind, sentBy: adminUid };
  try {
    const { id } = await sendMail({ to: t.to, content });
    const at = Timestamp.now();
    await log.set({ ...base, status: "sent", at, messageId: id });
    console.log(`[mail] ${kind} sent for creator=${creatorId} by=${adminUid}`);
    return { ok: true, sentAt: at.toDate().toISOString() };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    console.error(`[mail] ${kind} failed for creator=${creatorId} by=${adminUid}: ${reason}`);
    await log
      .set({ ...base, status: "failed", at: Timestamp.now(), reason: reason.slice(0, 300) })
      .catch((e) => console.error("[mail] could not record the failure", e));
    if (err instanceof MailRefusedError) {
      return { ok: false, status: 409, error: "This site only sends email to its test addresses, and this applicant's address is not one of them. Nothing was sent." };
    }
    if (err instanceof EmailNotConfiguredError) {
      return { ok: false, status: 502, error: "Email is not set up on this server, so nothing was sent." };
    }
    return { ok: false, status: 502, error: "The email could not be sent. Nothing reached the applicant. Try again." };
  }
}
