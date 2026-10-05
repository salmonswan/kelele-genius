import { describe, expect, it } from "vitest";
import { dueForReminder, kampalaDay, mayAnnounceReview } from "./progress";

describe("kampalaDay", () => {
  it("is the calendar day in Kampala, not in UTC", () => {
    // 22:30 UTC on the 4th is 01:30 on the 5th in Kampala.
    expect(kampalaDay(new Date("2026-10-04T22:30:00Z"))).toBe("2026-10-05");
    expect(kampalaDay(new Date("2026-10-04T20:30:00Z"))).toBe("2026-10-04");
  });
});

describe("dueForReminder", () => {
  it("is due on the day itself and after it", () => {
    expect(dueForReminder("2026-10-05", "2026-10-05")).toBe(true);
    expect(dueForReminder("2026-10-01", "2026-10-05")).toBe(true);
  });

  it("is not due before the day", () => {
    expect(dueForReminder("2026-10-06", "2026-10-05")).toBe(false);
  });

  it("is never due without a readable date", () => {
    expect(dueForReminder("", "2026-10-05")).toBe(false);
    expect(dueForReminder("soon", "2026-10-05")).toBe(false);
    expect(dueForReminder(undefined, "2026-10-05")).toBe(false);
  });
});

describe("mayAnnounceReview", () => {
  const base = { status: "pending", ownerUid: "u-owner", callerUid: "u-rev", callerHasSheet: true };

  it("allows it once a reviewer has saved a sheet on a waiting application", () => {
    expect(mayAnnounceReview(base)).toBe(true);
  });

  it("refuses when the caller has saved no sheet", () => {
    // Otherwise anyone signed in could make the app email an applicant.
    expect(mayAnnounceReview({ ...base, callerHasSheet: false })).toBe(false);
  });

  it("refuses for an application already decided", () => {
    expect(mayAnnounceReview({ ...base, status: "verified" })).toBe(false);
    expect(mayAnnounceReview({ ...base, status: "notYet" })).toBe(false);
  });

  it("refuses the applicant themselves", () => {
    expect(mayAnnounceReview({ ...base, callerUid: "u-owner" })).toBe(false);
  });
});
