import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import { applicantAddress } from "./address";
import { firstNameOf } from "./once";
import { dueForReminder, kampalaDay, mayAnnounceReview } from "./progress";
import { sendOnce, type SendOnceResult } from "./server";
import type { TemplateVars } from "./template";

function siteUrl(): string {
  return (process.env.SITE_URL ?? "").replace(/\/+$/, "");
}

function varsFor(creator: FirebaseFirestore.DocumentData): TemplateVars {
  const name = typeof creator.name === "string" ? creator.name : "";
  return {
    name,
    first_name: firstNameOf(name),
    skill: typeof creator.primarySkill === "string" && creator.primarySkill ? creator.primarySkill : "creative",
    site_url: siteUrl(),
    dashboard_url: `${siteUrl()}/dashboard`,
  };
}

/** "A reviewer has started on your application", once per application. */
export async function announceReviewStarted(
  callerUid: string,
  creatorId: string,
): Promise<SendOnceResult | "refused" | "missing"> {
  const ref = adminDb.collection("creators").doc(creatorId);
  const [snap, sheet, contact] = await Promise.all([
    ref.get(),
    ref.collection("scores").doc(callerUid).get(),
    ref.collection("contact").doc("current").get(),
  ]);
  if (!snap.exists) return "missing";
  const creator = snap.data() ?? {};
  if (!mayAnnounceReview({ status: creator.status, ownerUid: creator.userId, callerUid, callerHasSheet: sheet.exists })) {
    return "refused";
  }
  const to = await applicantAddress(creator.userId, contact.data()?.email);
  return sendOnce(creatorId, "review_started", to, varsFor(creator));
}

export interface ReminderRun {
  today: string;
  notYet: number;
  due: number;
  sent: number;
  already: number;
  failed: number;
  noAddress: number;
}

/**
 * Reminds every Not Yet applicant whose "apply again from" day has come.
 * Each is reminded once: sendOnce keeps the record. Run once a day. A
 * second run the same day finds them all already sent.
 */
export async function sendReapplyReminders(now = new Date()): Promise<ReminderRun> {
  const today = kampalaDay(now);
  const run: ReminderRun = { today, notYet: 0, due: 0, sent: 0, already: 0, failed: 0, noAddress: 0 };
  const waiting = await adminDb.collection("creators").where("status", "==", "notYet").get();
  run.notYet = waiting.size;
  for (const doc of waiting.docs) {
    try {
      const [review, contact] = await Promise.all([
        doc.ref.collection("review").doc("current").get(),
        doc.ref.collection("contact").doc("current").get(),
      ]);
      if (!dueForReminder(review.data()?.reapplyAfter, today)) continue;
      run.due += 1;
      const creator = doc.data();
      const to = await applicantAddress(creator.userId, contact.data()?.email);
      const result = await sendOnce(doc.id, "reapply_reminder", to, varsFor(creator));
      if (result === "sent") run.sent += 1;
      else if (result === "already") run.already += 1;
      else if (result === "no-address") run.noAddress += 1;
      else run.failed += 1;
    } catch (err) {
      // One applicant's failure must not stop the rest being reminded. It is
      // counted, and tomorrow's run tries again.
      run.failed += 1;
      console.error(`[reminder] creator=${doc.id} failed`, err instanceof Error ? err.message : err);
    }
  }
  // Said in full every time. "found 0" must read as plainly as any other
  // count, because a run that looked at nothing is how a broken query hides.
  console.log(
    `[reminder] ${today}: ${run.notYet} not yet, ${run.due} due, ${run.sent} sent, ${run.already} already reminded, ${run.noAddress} with no address, ${run.failed} failed`,
  );
  return run;
}
