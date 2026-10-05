import type { CreatorScore } from "@/types/creator-score";
import { blockersFor } from "./scoring";

export interface DecisionGate {
  canVerify: boolean;
  readyCount: number;
  // Why Verify is off, one line each, ready to show. Empty when it is on.
  reasons: string[];
}

/**
 * What an admin needs before verifying. A reviewer scores, an admin decides,
 * so the admin does not have to fill in a sheet of their own: one review
 * marked ready, with every minimum met and no red flag, is enough. The
 * evaluation spec makes the minimums and a clear set of red flags a condition
 * of passing, so a ready sheet that reports either one holds the decision up.
 *
 * A sheet that is not marked ready says nothing either way. Its boxes may
 * simply not be ticked yet.
 *
 * Pass every sheet on the application, the admin's own included if they
 * wrote one. Not Yet and Reject are never gated by this.
 */
export function decisionGate(
  sheets: readonly CreatorScore[],
  labels: { minimums: Record<string, string>; redFlags: Record<string, string> },
): DecisionGate {
  const ready = sheets.filter((s) => s.ready);
  if (ready.length === 0) {
    return { canVerify: false, readyCount: 0, reasons: ["No review is marked ready yet"] };
  }
  const reasons: string[] = [];
  for (const s of ready) {
    const blockers = blockersFor(s, labels);
    if (blockers.length > 0) {
      reasons.push(`${s.reviewerName || "A reviewer"}: ${blockers.join(", ")}`);
    }
  }
  return { canVerify: reasons.length === 0, readyCount: ready.length, reasons };
}
