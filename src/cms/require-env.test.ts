import { describe, expect, it } from "vitest";
import { required } from "./require-env";

describe("required", () => {
  it("returns the value when it is set", () => {
    expect(required("NEXT_PUBLIC_SANITY_PROJECT_ID", "abc12xyz")).toBe("abc12xyz");
  });

  it("throws when the value is undefined", () => {
    expect(() => required("NEXT_PUBLIC_SANITY_DATASET", undefined)).toThrow(
      /NEXT_PUBLIC_SANITY_DATASET/,
    );
  });

  it("throws when the value is an empty string", () => {
    expect(() => required("NEXT_PUBLIC_SANITY_DATASET", "")).toThrow(
      /NEXT_PUBLIC_SANITY_DATASET/,
    );
  });
});
