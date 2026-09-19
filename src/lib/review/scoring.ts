import type { Band, CreatorScore } from "@/types/creator-score";
import { MINIMUM_KEYS, RED_FLAG_KEYS } from "@/types/creator-score";

// Thresholds from the Genius Evaluation page: the three pillar averages add up
// to at most 15, a judgement call adds up to 3, 10 passes and 8 is a close
// call. The overall impression average is a marker beside the result, never
// part of it, which is what the evaluation sheet does.
export const PASS_THRESHOLD = 10;
export const CLOSE_THRESHOLD = 8;
export const MAX_JUDGEMENT = 3;

export interface ScoreResult {
  overallAverage: number;
  creative: number;
  technical: number;
  professional: number;
  total: number;
  judgement: number;
  finalScore: number;
  band: Band;
  minimumsMet: boolean;
  redFlagsClear: boolean;
  blockers: string[];
  scoredLines: number;
}

// 0 means "not scored" and drops out, so a pillar nobody scored averages 0
// rather than dragging the total down with zeros.
export function average(scores: Record<string, number>): number {
  const given = Object.values(scores).filter((n) => n >= 1 && n <= 5);
  if (given.length === 0) return 0;
  return given.reduce((a, b) => a + b, 0) / given.length;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function bandFor(finalScore: number): Band {
  if (finalScore >= PASS_THRESHOLD) return "pass";
  if (finalScore >= CLOSE_THRESHOLD) return "close";
  return "below";
}

export const BAND_LABELS: Record<Band, string> = {
  pass: "Pass",
  close: "Close call",
  below: "Below the line",
};

// What stops this application being verified at all. The spec makes the
// minimums and a clear set of red flags a condition of passing, so these are
// named one by one: a reviewer who cannot see which line is the problem
// cannot act on it.
export function blockersFor(
  score: CreatorScore,
  labels: { minimums: Record<string, string>; redFlags: Record<string, string> },
): string[] {
  const out: string[] = [];
  for (const k of MINIMUM_KEYS) {
    if (!score.minimums[k]) out.push(labels.minimums[k]);
  }
  for (const k of RED_FLAG_KEYS) {
    if (!score.redFlags[k]) out.push(labels.redFlags[k]);
  }
  return out;
}

export function scoreResult(
  score: CreatorScore,
  labels: { minimums: Record<string, string>; redFlags: Record<string, string> },
): ScoreResult {
  const creative = average(score.creative);
  const technical = average(score.technical);
  const professional = average(score.professional);
  const total = creative + technical + professional;
  const judgement = Math.min(MAX_JUDGEMENT, Math.max(0, score.judgement));
  const finalScore = total + judgement;
  const blockers = blockersFor(score, labels);
  const minimumsMet = MINIMUM_KEYS.every((k) => score.minimums[k]);
  const redFlagsClear = RED_FLAG_KEYS.every((k) => score.redFlags[k]);
  const scoredLines = [score.overall, score.creative, score.technical, score.professional]
    .flatMap((m) => Object.values(m))
    .filter((n) => n >= 1 && n <= 5).length;
  return {
    overallAverage: round2(average(score.overall)),
    creative: round2(creative),
    technical: round2(technical),
    professional: round2(professional),
    total: round2(total),
    judgement,
    finalScore: round2(finalScore),
    band: bandFor(finalScore),
    minimumsMet,
    redFlagsClear,
    blockers,
    scoredLines,
  };
}
