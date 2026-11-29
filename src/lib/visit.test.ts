import { describe, expect, it } from "vitest";
import {
  galleryReachedAt,
  hasExplored,
  isStaleCookieCleared,
  isTimedPromptDone,
  markExplored,
  markGalleryReached,
  markStaleCookieCleared,
  markTimedPromptDone,
  forgetStaleCookieCleared,
} from "./visit";

function fakeStore() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  };
}

describe("visit memory", () => {
  it("each flag is false on an empty store and true after its mark", () => {
    const s = fakeStore();
    expect(hasExplored(s)).toBe(false);
    expect(isTimedPromptDone(s)).toBe(false);
    expect(isStaleCookieCleared(s)).toBe(false);
    expect(galleryReachedAt(s)).toBe(null);
    markExplored(s);
    markTimedPromptDone(s);
    markStaleCookieCleared(s);
    expect(hasExplored(s)).toBe(true);
    expect(isTimedPromptDone(s)).toBe(true);
    expect(isStaleCookieCleared(s)).toBe(true);
  });

  it("forgets the stale cookie clear, so it can run again later in the visit", () => {
    const s = fakeStore();
    markStaleCookieCleared(s);
    forgetStaleCookieCleared(s);
    expect(isStaleCookieCleared(s)).toBe(false);
    markStaleCookieCleared(s);
    expect(isStaleCookieCleared(s)).toBe(true);
  });

  it("keeps the first time the gallery was reached", () => {
    const s = fakeStore();
    markGalleryReached(1000, s);
    markGalleryReached(5000, s);
    expect(galleryReachedAt(s)).toBe(1000);
  });

  it("answers safely when storage throws", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(hasExplored(broken)).toBe(false);
    expect(galleryReachedAt(broken)).toBe(null);
    expect(() => markExplored(broken)).not.toThrow();
    expect(() => markGalleryReached(1, broken)).not.toThrow();
  });
});
