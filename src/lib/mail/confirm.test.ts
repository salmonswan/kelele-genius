import { describe, expect, it } from "vitest";
import { addressesMatch, mayResend } from "./confirm";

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
