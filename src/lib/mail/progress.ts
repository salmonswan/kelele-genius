// The two emails that go out by themselves after the first one: "a reviewer
// has started" and the reminder that a person may apply again. Pure.

/** The calendar day in Kampala, as YYYY-MM-DD. Dates here are local days. */
export function kampalaDay(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Kampala",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * Whether a Not Yet applicant may apply again today. `reapplyAfter` is the
 * day stored with the decision. Both are YYYY-MM-DD, which sort as text.
 */
export function dueForReminder(reapplyAfter: unknown, today: string): boolean {
  if (typeof reapplyAfter !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(reapplyAfter)) return false;
  return reapplyAfter <= today;
}

/**
 * Whether the caller may trigger "a reviewer has started on your
 * application". The proof is their own saved score sheet: the rules only
 * let a reviewer of that category, or an admin, write one, and never on
 * their own application. So no one else can make the app write to an
 * applicant.
 */
export function mayAnnounceReview(input: {
  status: unknown;
  ownerUid: unknown;
  callerUid: string;
  callerHasSheet: boolean;
}): boolean {
  if (input.status !== "pending") return false;
  if (input.ownerUid === input.callerUid) return false;
  return input.callerHasSheet;
}
