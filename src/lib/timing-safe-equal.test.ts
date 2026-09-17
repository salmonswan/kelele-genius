import { describe, expect, it } from "vitest";
import { timingSafeEqualString } from "./timing-safe-equal";

describe("timingSafeEqualString", () => {
  it("accepts two identical secrets", () => {
    expect(timingSafeEqualString("s3cret-value", "s3cret-value")).toBe(true);
  });

  it("rejects two different secrets of the same length", () => {
    expect(timingSafeEqualString("s3cret-value", "s3cret-valur")).toBe(false);
  });

  it("rejects secrets of different lengths without throwing", () => {
    expect(timingSafeEqualString("short", "much-longer-secret")).toBe(false);
  });

  it("rejects an empty presented value against a real secret", () => {
    expect(timingSafeEqualString("", "s3cret-value")).toBe(false);
  });

  it("rejects a value that only shares a prefix", () => {
    expect(timingSafeEqualString("s3cret", "s3cret-value")).toBe(false);
  });
});
