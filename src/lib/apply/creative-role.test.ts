import { describe, expect, it } from "vitest";
import { nextRole } from "./creative-role";

describe("nextRole", () => {
  it("promotes a finder who has a creator record", () => {
    expect(nextRole("finder", true)).toBe("creative");
  });

  it("leaves a finder alone when there is no creator record yet", () => {
    expect(nextRole("finder", false)).toBeNull();
  });

  it("leaves an existing creative alone", () => {
    expect(nextRole("creative", true)).toBeNull();
  });

  it("never touches an admin, even with a creator record", () => {
    expect(nextRole("admin", true)).toBeNull();
  });

  it("leaves an undefined role alone", () => {
    expect(nextRole(undefined, true)).toBeNull();
  });

  it("leaves a null role alone", () => {
    expect(nextRole(null, true)).toBeNull();
  });

  it("leaves a non-string role alone", () => {
    expect(nextRole(1, true)).toBeNull();
  });

  it("leaves an unknown role string alone", () => {
    expect(nextRole("moderator", true)).toBeNull();
  });
});
