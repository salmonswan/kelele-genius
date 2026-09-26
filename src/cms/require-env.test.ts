import { describe, expect, it } from "vitest";
import { required } from "./require-env";

describe("required", () => {
  it("returns the value when it is set", () => {
    expect(required("NEXT_PUBLIC_CMS_URL", "abc12xyz")).toBe("abc12xyz");
  });

  it("throws when the value is undefined", () => {
    expect(() => required("NEXT_PUBLIC_FIREBASE_PROJECT_ID", undefined)).toThrow(
      /NEXT_PUBLIC_FIREBASE_PROJECT_ID/,
    );
  });

  it("throws when the value is an empty string", () => {
    expect(() => required("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "")).toThrow(
      /NEXT_PUBLIC_FIREBASE_PROJECT_ID/,
    );
  });
});
