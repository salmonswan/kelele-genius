import { describe, expect, it } from "vitest";
import { average, bandFor, blockersFor, scoreResult } from "./scoring";
import {
  MINIMUM_LABELS,
  RED_FLAG_LABELS,
  emptyScore,
  scoreFromFirestore,
  type CreatorScore,
} from "@/types/creator-score";

const LABELS = { minimums: MINIMUM_LABELS, redFlags: RED_FLAG_LABELS };

function filled(patch: Partial<CreatorScore> = {}): CreatorScore {
  return {
    ...emptyScore("uid-1", "Tobi"),
    minimums: { completeApplication: true, profilePhoto: true, portfolioMinimum: true },
    redFlags: { noFalsehoods: true, noUndisclosedAi: true, noFalseAuthorship: true },
    ...patch,
  };
}

describe("average", () => {
  it("leaves unscored lines out", () => {
    expect(average({ a: 2, b: 5, c: 4, d: 0, e: 0 })).toBeCloseTo(3.666, 2);
  });

  it("is 0 when nothing was scored", () => {
    expect(average({ a: 0, b: 0 })).toBe(0);
    expect(average({})).toBe(0);
  });

  it("ignores a score outside 1 to 5", () => {
    expect(average({ a: 4, b: 9, c: -2 })).toBe(4);
  });
});

describe("bandFor", () => {
  it("passes at 10 and above", () => {
    expect(bandFor(10)).toBe("pass");
    expect(bandFor(15)).toBe("pass");
  });

  it("is a close call from 8 up to 10", () => {
    expect(bandFor(8)).toBe("close");
    expect(bandFor(9.99)).toBe("close");
  });

  it("is below the line under 8", () => {
    expect(bandFor(7.99)).toBe("below");
    expect(bandFor(0)).toBe("below");
  });
});

describe("scoreResult", () => {
  // The worked example on the evaluation sheet, with the scores it shows.
  it("works out the example from the evaluation sheet", () => {
    const r = scoreResult(
      filled({
        overall: { creativityTaste: 3, conduct: 3, communication: 5 },
        creative: { compositions: 2, concepts: 5, creativeVoice: 4 },
        technical: { outputQuality: 3, innovation: 5, expressiveAnimation: 5, breadthOfSkills: 2 },
        professional: { clientExperience: 1, cleanApplication: 4 },
        judgement: 2,
      }),
      LABELS,
    );
    expect(r.overallAverage).toBe(3.67);
    expect(r.creative).toBe(3.67);
    expect(r.technical).toBe(3.75);
    // The sheet prints 2 here while its own two scores, 1 and 4, average 2.5.
    // We average the scored lines, so the total is 0.5 higher than the sheet's.
    expect(r.professional).toBe(2.5);
    expect(r.total).toBe(9.92);
    expect(r.finalScore).toBe(11.92);
    expect(r.band).toBe("pass");
  });

  it("keeps the overall impression out of the final score", () => {
    const r = scoreResult(
      filled({ overall: { creativityTaste: 5, conduct: 5, communication: 5 }, judgement: 0 }),
      LABELS,
    );
    expect(r.overallAverage).toBe(5);
    expect(r.finalScore).toBe(0);
  });

  it("caps the judgement call at 3", () => {
    const r = scoreResult(filled({ judgement: 7 }), LABELS);
    expect(r.judgement).toBe(3);
    expect(r.finalScore).toBe(3);
  });

  it("names every missing minimum and red flag", () => {
    const r = scoreResult(emptyScore(), LABELS);
    expect(r.minimumsMet).toBe(false);
    expect(r.redFlagsClear).toBe(false);
    expect(r.blockers).toHaveLength(6);
    expect(r.blockers).toContain(MINIMUM_LABELS.profilePhoto);
    expect(r.blockers).toContain(RED_FLAG_LABELS.noUndisclosedAi);
  });

  it("has no blockers once the minimums and red flags are settled", () => {
    expect(blockersFor(filled(), LABELS)).toEqual([]);
  });

  it("counts how many lines were scored", () => {
    const r = scoreResult(
      filled({ creative: { compositions: 4, concepts: 0 }, technical: { innovation: 3 } }),
      LABELS,
    );
    expect(r.scoredLines).toBe(2);
  });
});

describe("scoreFromFirestore", () => {
  it("reads a stored sheet back", () => {
    const s = scoreFromFirestore("uid-1", {
      reviewerName: "Tobi",
      minimums: { completeApplication: true, profilePhoto: false },
      redFlags: { noFalsehoods: true },
      creative: { compositions: 4 },
      judgement: 2,
      comments: { creative: "Strong colour work." },
    });
    expect(s.reviewerUid).toBe("uid-1");
    expect(s.reviewerName).toBe("Tobi");
    expect(s.minimums.completeApplication).toBe(true);
    expect(s.minimums.portfolioMinimum).toBe(false);
    expect(s.redFlags.noUndisclosedAi).toBe(false);
    expect(s.creative.compositions).toBe(4);
    expect(s.judgement).toBe(2);
    expect(s.comments.creative).toBe("Strong colour work.");
    expect(s.comments.overall).toBe("");
  });

  it("drops rubbish rather than trusting it", () => {
    const s = scoreFromFirestore("uid-1", {
      creative: { compositions: "5", concepts: 12, creativeVoice: 4.4 },
      judgement: 99,
      minimums: "nonsense",
    });
    expect(s.creative.compositions).toBe(0);
    expect(s.creative.concepts).toBe(0);
    expect(s.creative.creativeVoice).toBe(4);
    expect(s.judgement).toBe(3);
    expect(s.minimums.completeApplication).toBe(false);
  });
});
