import { describe, expect, it } from "vitest";
import { currentGrantState, resolveApplyScreen, type GrantRecord } from "./apply-screen";

const base = {
  authLoading: false,
  isSignedIn: false,
  editMode: false,
  skipGrantCheck: false,
  joining: false,
  grantState: "checking" as const,
  submitted: false,
};

describe("currentGrantState", () => {
  it("reads the stored state when the uid matches", () => {
    const grant: GrantRecord = { uid: "abc", state: "granted" };
    expect(currentGrantState(grant, "abc")).toBe("granted");
  });

  it("reports checking when the uid does not match", () => {
    const grant: GrantRecord = { uid: "abc", state: "granted" };
    expect(currentGrantState(grant, "xyz")).toBe("checking");
    expect(currentGrantState(grant, null)).toBe("checking");
  });
});

describe("resolveApplyScreen", () => {
  it("shows the auth spinner first, regardless of anything else", () => {
    expect(resolveApplyScreen({ ...base, authLoading: true, editMode: true })).toBe("auth-loading");
  });

  it("sends a signed-out editor to sign in, not to the join screen", () => {
    expect(resolveApplyScreen({ ...base, editMode: true, isSignedIn: false })).toBe("sign-in-required");
  });

  it("shows the join screen to a signed-out new applicant", () => {
    expect(resolveApplyScreen({ ...base, isSignedIn: false })).toBe("join");
  });

  it("walks a signed-in admin straight to the form", () => {
    expect(
      resolveApplyScreen({ ...base, isSignedIn: true, skipGrantCheck: true, grantState: "needed" }),
    ).toBe("form");
  });

  it("shows the code-only screen to a signed-in account with no grant", () => {
    expect(resolveApplyScreen({ ...base, isSignedIn: true, grantState: "needed" })).toBe("invite-code");
  });

  it("shows the retry screen when the grant check itself failed", () => {
    expect(resolveApplyScreen({ ...base, isSignedIn: true, grantState: "error" })).toBe("grant-check-failed");
  });

  it("shows the success screen once submitted", () => {
    expect(
      resolveApplyScreen({ ...base, isSignedIn: true, skipGrantCheck: true, submitted: true }),
    ).toBe("submitted");
  });

  // This is the join screen's whole reason for existing: the moment an
  // account is created mid-flow, isSignedIn flips true, and the wizard's
  // own grant check would otherwise show the code-only screen before the
  // new account has had a chance to redeem its code. "joining" must hold
  // the join screen up through that whole window.
  it("never shows the code-only screen while an account is created mid-flow, even if the grant check races ahead and comes back needed", () => {
    // Before submit: signed out, not yet joining.
    let screen = resolveApplyScreen({ ...base, isSignedIn: false, joining: false });
    expect(screen).toBe("join");

    // The join screen reports busy just before the account is created.
    screen = resolveApplyScreen({ ...base, isSignedIn: false, joining: true });
    expect(screen).toBe("join");

    // The account now exists. isSignedIn flips true. The redeem call is
    // still in flight, and joining is still true.
    screen = resolveApplyScreen({ ...base, isSignedIn: true, joining: true, grantState: "checking" });
    expect(screen).toBe("join");

    // Even if the wizard's own /api/invites/grant poll races ahead and
    // resolves to "needed" before the redeem call finishes, joining still
    // wins: this must not flash the code-only screen.
    screen = resolveApplyScreen({ ...base, isSignedIn: true, joining: true, grantState: "needed" });
    expect(screen).toBe("join");

    // The redeem call lands. onGranted flips grantState to "granted" and
    // joining to false in the same update.
    screen = resolveApplyScreen({ ...base, isSignedIn: true, joining: false, grantState: "granted" });
    expect(screen).toBe("form");
  });

  it("falls through to the code-only screen if the code could not be redeemed after all", () => {
    // The account was created (isSignedIn true), joining has ended, and no
    // grant exists. The person can retry with a different code from here.
    expect(
      resolveApplyScreen({ ...base, isSignedIn: true, joining: false, grantState: "needed" }),
    ).toBe("invite-code");
  });
});
