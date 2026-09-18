import { describe, expect, it } from "vitest";
import { isEmailAllowed } from "./allowlist";

describe("isEmailAllowed", () => {
  it("refuses everything when the setting is unset, so a missing config fails closed", () => {
    expect(isEmailAllowed("anyone@example.com", undefined)).toBe(false);
    expect(isEmailAllowed("anyone@example.com", "")).toBe(false);
    expect(isEmailAllowed("anyone@example.com", "   ")).toBe(false);
  });

  it("allows everything when the setting is exactly *, which is production", () => {
    expect(isEmailAllowed("anyone@example.com", "*")).toBe(true);
  });

  it("allows only listed addresses, ignoring case and spaces", () => {
    const list = " tester@kelele.test , Other@Example.com ";
    expect(isEmailAllowed("TESTER@kelele.test", list)).toBe(true);
    expect(isEmailAllowed("other@example.com", list)).toBe(true);
    expect(isEmailAllowed("real.creator@gmail.com", list)).toBe(false);
  });
});
