import { describe, expect, it } from "vitest";
import { ATTEMPT_LIMIT, ATTEMPT_WINDOW_MS, decideAttempt } from "./attempt-limit";

const T0 = 1_800_000_000_000;

function fill(start: number, gapMs: number): number[] {
  let hits: number[] = [];
  for (let i = 0; i < ATTEMPT_LIMIT; i++) {
    const decision = decideAttempt(hits, start + i * gapMs);
    if (!decision.admit) throw new Error(`try ${i + 1} was refused`);
    hits = decision.hits;
  }
  return hits;
}

describe("decideAttempt", () => {
  it("lets in the first five tries", () => {
    expect(fill(T0, 1000)).toEqual([T0, T0 + 1000, T0 + 2000, T0 + 3000, T0 + 4000]);
  });

  it("refuses the sixth try inside the window", () => {
    const hits = fill(T0, 1000);
    expect(decideAttempt(hits, T0 + 5000)).toEqual({ admit: false, retryAfterSeconds: 55 });
  });

  it("rounds the wait up, and never says zero", () => {
    const hits = fill(T0, 0);
    expect(decideAttempt(hits, T0 + ATTEMPT_WINDOW_MS - 1)).toEqual({
      admit: false,
      retryAfterSeconds: 1,
    });
  });

  it("lets in again once the oldest try is 60 seconds old", () => {
    const hits = fill(T0, 1000);
    const decision = decideAttempt(hits, T0 + ATTEMPT_WINDOW_MS);
    expect(decision).toEqual({
      admit: true,
      hits: [T0 + 1000, T0 + 2000, T0 + 3000, T0 + 4000, T0 + ATTEMPT_WINDOW_MS],
    });
  });

  it("never keeps more than five times", () => {
    let hits: number[] = [];
    for (let i = 0; i < 40; i++) {
      const decision = decideAttempt(hits, T0 + i * 20_000);
      if (decision.admit) hits = decision.hits;
      expect(hits.length).toBeLessThanOrEqual(ATTEMPT_LIMIT);
    }
  });

  it("does not care what order the stored times are in", () => {
    const hits = [T0 + 4000, T0, T0 + 2000, T0 + 1000, T0 + 3000];
    expect(decideAttempt(hits, T0 + 5000)).toEqual({ admit: false, retryAfterSeconds: 55 });
  });
});
