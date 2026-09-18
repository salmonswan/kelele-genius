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
    expect(normaliseInviteCode("klx7-m4qp")).toBe("KLX7M4QP");
    expect(normaliseInviteCode(" KLX7 M4QP ")).toBe("KLX7M4QP");
    expect(normaliseInviteCode("KLX7M4QP")).toBe("KLX7M4QP");
  });
});

describe("formatInviteCode", () => {
  it("puts a hyphen in the middle", () => {
    expect(formatInviteCode("KLX7M4QP")).toBe("KLX7-M4QP");
  });
});

describe("hashInviteCode", () => {
  it("is the hex SHA-256 of the code", () => {
    // echo -n KLX7M4QP | sha256sum
    expect(hashInviteCode("KLX7M4QP")).toBe(
      "0e1572977a3252466854285bc222f3efd2771299a678815e3ed33dffb2b9a108",
    );
  });

  it("gives the same hash for every typed form of one code", () => {
    const a = hashInviteCode(normaliseInviteCode("klx7-m4qp"));
    const b = hashInviteCode(normaliseInviteCode("KLX7 M4QP"));
    expect(a).toBe(b);
  });
});
