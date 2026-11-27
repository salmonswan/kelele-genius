import { describe, expect, it } from "vitest";
import { TIMED_PROMPT_MS, timedPromptDelay } from "./timed-prompt";

const base = {
  now: 1000,
  reachedAt: 1000,
  done: false,
  signedIn: false,
  authLoading: false,
  popupOpen: false,
  pathname: "/",
};

describe("timedPromptDelay", () => {
  it("waits the full 30 seconds from first reaching the gallery", () => {
    expect(TIMED_PROMPT_MS).toBe(30_000);
    expect(timedPromptDelay(base)).toBe(30000);
  });
  it("waits only what is left", () => {
    expect(timedPromptDelay({ ...base, now: 21000 })).toBe(10000);
  });
  it("opens at once when the time has passed", () => {
    expect(timedPromptDelay({ ...base, now: 99000 })).toBe(0);
  });
  it("runs on a profile page", () => {
    expect(timedPromptDelay({ ...base, pathname: "/profile/abc" })).toBe(30000);
  });
  it.each(["signedIn", "done", "popupOpen", "authLoading"] as const)(
    "does not schedule when %s",
    (k) => {
      expect(timedPromptDelay({ ...base, [k]: true })).toBe(null);
    },
  );
  it("does not schedule before the gallery was reached", () => {
    expect(timedPromptDelay({ ...base, reachedAt: null })).toBe(null);
  });
  it.each(["/login", "/dashboard", "/profile"])(
    "does not schedule on %s",
    (pathname) => {
      expect(timedPromptDelay({ ...base, pathname })).toBe(null);
    },
  );
});
