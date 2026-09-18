import { describe, expect, it } from "vitest";
import { INVITE_ALPHABET, formatInviteCode, normaliseInviteCode } from "./code";
import { generateInviteCode, hashInviteCode } from "./hash";

describe("generateInviteCode", () => {
  it("makes 8 characters from the alphabet", () => {
    for (let i = 0; i < 200; i++) {
      const code = generateInviteCode();
      expect(code).toHaveLength(8);
      for (const ch of code) expect(INVITE_ALPHABET).toContain(ch);
    }
  });

  it("leaves out look-alike characters", () => {
    for (const ch of ["0", "O", "1", "I", "L"]) {
      expect(INVITE_ALPHABET).not.toContain(ch);
    }
  });

  it("uses the random source it is given", () => {
    expect(generateInviteCode(() => 0)).toBe("AAAAAAAA");
  });
});

describe("normaliseInviteCode", () => {
  it("accepts the formatted, spaced and lower case forms", () => {
    expect(normaliseInviteCode("kmx7-h4qp")).toBe("KMX7H4QP");
    expect(normaliseInviteCode(" KMX7 H4QP ")).toBe("KMX7H4QP");
    expect(normaliseInviteCode("KMX7H4QP")).toBe("KMX7H4QP");
  });
});

describe("formatInviteCode", () => {
  it("puts a hyphen in the middle", () => {
    expect(formatInviteCode("KMX7H4QP")).toBe("KMX7-H4QP");
  });
});

describe("hashInviteCode", () => {
  it("is the hex SHA-256 of the code", () => {
    // printf %s KMX7H4QP | sha256sum
    expect(hashInviteCode("KMX7H4QP")).toBe(
      "64e2e124b7554ad82e76a67b530a443e2de94c2e37674333cef2c46d69aacd4c",
    );
  });

  it("gives the same hash for every typed form of one code", () => {
    const a = hashInviteCode(normaliseInviteCode("kmx7-h4qp"));
    const b = hashInviteCode(normaliseInviteCode("KMX7 H4QP"));
    expect(a).toBe(b);
  });
});
