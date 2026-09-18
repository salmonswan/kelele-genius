import { describe, expect, it } from "vitest";
import { decideRedeem, displayState, type InviteRecord } from "./decide";

const now = new Date("2026-09-18T12:00:00Z");
const future = new Date("2026-10-18T12:00:00Z");
const past = new Date("2026-09-18T11:59:59Z");
const waiting: InviteRecord = { status: "waiting", expiresAt: future };

describe("decideRedeem", () => {
  it("grants a waiting, unexpired invite", () => {
    expect(decideRedeem(waiting, false, now)).toEqual({ kind: "grant" });
  });

  it("does not spend an invite for an account that already has a grant", () => {
    expect(decideRedeem(waiting, true, now)).toEqual({ kind: "already-granted" });
    expect(decideRedeem(null, true, now)).toEqual({ kind: "already-granted" });
  });

  it("refuses an unknown code", () => {
    expect(decideRedeem(null, false, now)).toEqual({ kind: "refuse", reason: "unknown" });
  });

  it("refuses used and cancelled invites", () => {
    expect(decideRedeem({ ...waiting, status: "used" }, false, now)).toEqual({ kind: "refuse", reason: "used" });
    expect(decideRedeem({ ...waiting, status: "cancelled" }, false, now)).toEqual({ kind: "refuse", reason: "cancelled" });
  });

  it("refuses an expired invite, including at the exact expiry moment", () => {
    expect(decideRedeem({ ...waiting, expiresAt: past }, false, now)).toEqual({ kind: "refuse", reason: "expired" });
    expect(decideRedeem({ ...waiting, expiresAt: now }, false, now)).toEqual({ kind: "refuse", reason: "expired" });
  });
});

describe("displayState", () => {
  it("reports expiry only for waiting invites", () => {
    expect(displayState(waiting, now)).toBe("waiting");
    expect(displayState({ ...waiting, expiresAt: past }, now)).toBe("expired");
    expect(displayState({ status: "used", expiresAt: past }, now)).toBe("used");
    expect(displayState({ status: "cancelled", expiresAt: past }, now)).toBe("cancelled");
  });
});
