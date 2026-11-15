import { describe, expect, it } from "vitest";
import { addressesMatch, mayResend, ownConfirmLink, ownResetLink } from "./confirm";

describe("addressesMatch", () => {
  it("matches the same address whatever its case or spacing", () => {
    expect(addressesMatch("Amina@Example.com ", " amina@example.com")).toBe(true);
  });

  it("does not match a different address", () => {
    expect(addressesMatch("amina@example.com", "amina@example.org")).toBe(false);
    expect(addressesMatch("amina+x@example.com", "amina@example.com")).toBe(false);
  });

  it("never matches when either side is missing", () => {
    // Two missing addresses are not "the same address".
    expect(addressesMatch("", "")).toBe(false);
    expect(addressesMatch(undefined, "a@example.com")).toBe(false);
    expect(addressesMatch("a@example.com", null)).toBe(false);
  });
});

describe("mayResend", () => {
  const now = new Date("2026-10-05T12:00:00Z");
  it("allows the first link", () => {
    expect(mayResend(null, now)).toBe(true);
  });
  it("refuses another within a minute, and allows one after", () => {
    expect(mayResend(new Date("2026-10-05T11:59:30Z"), now)).toBe(false);
    expect(mayResend(new Date("2026-10-05T11:58:59Z"), now)).toBe(true);
  });
});

describe("ownConfirmLink", () => {
  const firebase = "https://kelele-genius.firebaseapp.com/__/auth/action?mode=verifyEmail&oobCode=AbC-123_x&apiKey=k&lang=en";

  it("points at this site, carrying only the one-time code", () => {
    expect(ownConfirmLink(firebase, "https://genius.example/")).toBe("https://genius.example/confirm?code=AbC-123_x");
  });

  it("is null when Firebase's link holds no code", () => {
    expect(ownConfirmLink("https://x.example/__/auth/action?mode=verifyEmail", "https://genius.example")).toBeNull();
    expect(ownConfirmLink("not a link", "https://genius.example")).toBeNull();
  });
});

describe("ownResetLink", () => {
  const firebase = "https://kelele-genius.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=Zz9-8_y&apiKey=k&lang=en";

  it("points at this site's reset page, carrying only the one-time code", () => {
    expect(ownResetLink(firebase, "https://genius.example/")).toBe("https://genius.example/reset?code=Zz9-8_y");
  });

  it("is null when Firebase's link holds no code", () => {
    expect(ownResetLink("https://x.example/__/auth/action?mode=resetPassword", "https://genius.example")).toBeNull();
  });
});
