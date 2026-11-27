import { describe, expect, it, vi } from "vitest";
import { isPublicPath } from "./auth-gate";

// auth-gate pulls in the Firebase client, which cannot start without keys.
vi.mock("@/stores/auth", () => ({ useAuthStore: () => null, useCurrentUser: () => null }));

describe("isPublicPath", () => {
  it.each([
    ["/", true],
    ["/profile/x", true],
    ["/profile", true],
    ["/dashboard", false],
    ["/admin", false],
    ["/profiles", false],
  ])("%s gives %s", (path, expected) => {
    expect(isPublicPath(path)).toBe(expected);
  });
});
