import { describe, expect, it } from "vitest";
import { authErrorMessage, FALLBACK_AUTH_ERROR } from "./error-message";

const MAPPED = [
  "auth/invalid-credential",
  "auth/invalid-login-credentials",
  "auth/wrong-password",
  "auth/user-not-found",
  "auth/email-already-in-use",
  "auth/invalid-email",
  "auth/missing-email",
  "auth/weak-password",
  "auth/missing-password",
  "auth/too-many-requests",
  "auth/network-request-failed",
  "auth/user-disabled",
  "auth/operation-not-allowed",
];

describe("authErrorMessage", () => {
  it.for(MAPPED)("gives %s a sentence of its own", (code) => {
    expect(authErrorMessage(code)).not.toBe(FALLBACK_AUTH_ERROR);
  });

  it.for(MAPPED)("never shows the code or the vendor for %s", (code) => {
    const message = authErrorMessage(code);
    expect(message).not.toContain("auth/");
    expect(message).not.toContain("Firebase");
  });

  it("reads the same for every shape of wrong credentials", () => {
    const wrong = authErrorMessage("auth/invalid-credential");
    expect(authErrorMessage("auth/wrong-password")).toBe(wrong);
    expect(authErrorMessage("auth/user-not-found")).toBe(wrong);
    expect(authErrorMessage("auth/invalid-login-credentials")).toBe(wrong);
  });

  it("tells someone whose address is taken to sign in", () => {
    expect(authErrorMessage("auth/email-already-in-use")).toBe(
      "That email address already has an account. Sign in instead.",
    );
  });

  it("falls back for a code it has never seen", () => {
    expect(authErrorMessage("auth/some-future-code")).toBe(FALLBACK_AUTH_ERROR);
  });

  it("falls back when there is no code at all", () => {
    expect(authErrorMessage(undefined)).toBe(FALLBACK_AUTH_ERROR);
    expect(authErrorMessage("")).toBe(FALLBACK_AUTH_ERROR);
  });

  // The whole point of the mapping. The fallback must not be a way for the
  // raw string to reach the screen by another route.
  it("never returns the raw Firebase text", () => {
    expect(FALLBACK_AUTH_ERROR).not.toContain("Firebase");
    expect(FALLBACK_AUTH_ERROR).not.toContain("auth/");
  });
});
