import { describe, expect, it } from "vitest";
import { emptyScore, MINIMUM_LABELS, RED_FLAG_LABELS, type CreatorScore } from "@/types/creator-score";
import { decisionGate } from "./decision";

const LABELS = { minimums: MINIMUM_LABELS, redFlags: RED_FLAG_LABELS };

function sheet(name: string, patch: Partial<CreatorScore> = {}): CreatorScore {
  return {
    ...emptyScore(name, name),
    minimums: { completeApplication: true, profilePhoto: true, portfolioMinimum: true },
    redFlags: { noFalsehoods: true, noUndisclosedAi: true, noFalseAuthorship: true },
    ready: true,
    ...patch,
  };
}

describe("decisionGate", () => {
  it("allows a verify when one finished review has nothing blocking", () => {
    expect(decisionGate([sheet("Amy")], LABELS)).toEqual({
      canVerify: true,
      readyCount: 1,
      reasons: [],
    });
  });

  it("allows a verify on several finished, clear reviews", () => {
    const gate = decisionGate([sheet("Amy"), sheet("Ben")], LABELS);
    expect(gate.canVerify).toBe(true);
    expect(gate.readyCount).toBe(2);
  });

  it("refuses when there is no sheet at all", () => {
    expect(decisionGate([], LABELS)).toEqual({
      canVerify: false,
      readyCount: 0,
      reasons: ["No review is marked ready yet"],
    });
  });

  it("refuses when sheets exist but none is marked ready", () => {
    const gate = decisionGate([sheet("Amy", { ready: false })], LABELS);
    expect(gate.canVerify).toBe(false);
    expect(gate.reasons).toEqual(["No review is marked ready yet"]);
  });

  it("refuses when a finished review has an unmet minimum, and names whose and which", () => {
    const amy = sheet("Amy", {
      minimums: { completeApplication: true, profilePhoto: false, portfolioMinimum: true },
    });
    const gate = decisionGate([amy, sheet("Ben")], LABELS);
    expect(gate.canVerify).toBe(false);
    expect(gate.readyCount).toBe(2);
    expect(gate.reasons).toEqual(["Amy: Good profile photo"]);
  });

  it("refuses when a finished review raised a red flag", () => {
    const ben = sheet("Ben", {
      redFlags: { noFalsehoods: true, noUndisclosedAi: false, noFalseAuthorship: true },
    });
    const gate = decisionGate([sheet("Amy"), ben], LABELS);
    expect(gate.canVerify).toBe(false);
    expect(gate.reasons).toEqual(["Ben: No undisclosed AI contribution"]);
  });

  it("ignores what an unfinished sheet says, either way", () => {
    // Ben has not finished, so his empty boxes do not block Amy's clear one.
    const ben = { ...emptyScore("Ben", "Ben"), ready: false };
    expect(decisionGate([sheet("Amy"), ben], LABELS).canVerify).toBe(true);
  });

  it("names a reviewer with no name as A reviewer", () => {
    const anon = sheet("", {
      minimums: { completeApplication: false, profilePhoto: true, portfolioMinimum: true },
    });
    expect(decisionGate([anon], LABELS).reasons).toEqual([
      "A reviewer: Application fully completed",
    ]);
  });
});
