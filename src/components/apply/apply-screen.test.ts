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
  // account is created mid-flow, the wizard's own auth store and grant
  // check would otherwise show a spinner and then the code-only screen
  // before the new account has had a chance to redeem its code. "joining"
  // must hold the join screen up through that whole window, against the
  // exact sequence the real auth store produces (see
  // src/stores/auth.ts:36-60): isSignedIn stays false and loading flips
  // true the instant createUserWithEmailAndPassword resolves, and only
  // turns isSignedIn true, loading false once the users/{uid} snapshot
  // arrives, one network round trip later.
  it("never shows the code-only screen or a spinner while an account is created mid-flow, even if the grant check races ahead and comes back needed", () => {
    // Before submit: signed out, not yet joining.
    let screen = resolveApplyScreen({ ...base, isSignedIn: false, authLoading: false, joining: false });
    expect(screen).toBe("join");

    // The join screen reports busy just before the account is created.
    screen = resolveApplyScreen({ ...base, isSignedIn: false, authLoading: false, joining: true });
    expect(screen).toBe("join");

    // createUserWithEmailAndPassword resolves. onAuthStateChanged fires and
    // the store sets loading true immediately, before isSignedIn (which
    // depends on the Firestore user doc) has any way to become true yet.
    // This exact tuple is what C1 got wrong: authLoading true must not win
    // over joining here.
    screen = resolveApplyScreen({ ...base, isSignedIn: false, authLoading: true, joining: true });
    expect(screen).toBe("join");

    // The users/{uid} snapshot arrives: isSignedIn flips true, loading
    // flips false. The redeem call is still in flight, and joining is
    // still true.
    screen = resolveApplyScreen({ ...base, isSignedIn: true, authLoading: false, joining: true, grantState: "checking" });
    expect(screen).toBe("join");

    // Even if the wizard's own /api/invites/grant poll races ahead and
    // resolves to "needed" before the redeem call finishes, joining still
    // wins: this must not flash the code-only screen.
    screen = resolveApplyScreen({ ...base, isSignedIn: true, authLoading: false, joining: true, grantState: "needed" });
    expect(screen).toBe("join");

    // The redeem call lands. onGranted flips grantState to "granted" and
    // joining to false in the same update.
    screen = resolveApplyScreen({ ...base, isSignedIn: true, authLoading: false, joining: false, grantState: "granted" });
    expect(screen).toBe("form");
  });

  // C1 regression, isolated: this single tuple is the one the fix reorders
  // for. Under the old ordering (authLoading checked before joining) this
  // returned "auth-loading", unmounting JoinAsCreator mid-submit and
  // losing its typed fields, its submitting flag, and any error it was
  // about to show.
  it("C1: keeps the join screen up when the auth store is loading and the join screen is busy", () => {
    expect(
      resolveApplyScreen({ ...base, isSignedIn: false, authLoading: true, joining: true }),
    ).toBe("join");
  });

  it("falls through to the code-only screen if the code could not be redeemed after all", () => {
    // The account was created (isSignedIn true), joining has ended, and no
    // grant exists. The person can retry with a different code from here.
    expect(
      resolveApplyScreen({ ...base, isSignedIn: true, joining: false, grantState: "needed" }),
    ).toBe("invite-code");
  });

  it("holds a new application on the spinner until the account is known to have none", () => {
    const signedIn = { ...base, isSignedIn: true, grantState: "granted" as const };
    expect(resolveApplyScreen({ ...signedIn, existing: "checking" })).toBe("auth-loading");
    expect(resolveApplyScreen({ ...signedIn, existing: "failed" })).toBe("existing-check-failed");
    expect(resolveApplyScreen({ ...signedIn, existing: "none" })).toBe("form");
  });

  it("does not let the lookup hide the join screen mid-join or hold up an edit", () => {
    expect(resolveApplyScreen({ ...base, joining: true, existing: "checking" })).toBe("join");
    expect(resolveApplyScreen({ ...base, isSignedIn: false, existing: "checking" })).toBe("join");
    expect(
      resolveApplyScreen({ ...base, isSignedIn: true, editMode: true, skipGrantCheck: true, existing: "checking" }),
    ).toBe("form");
  });
});
