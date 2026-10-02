// Five tries in any 60 seconds. Front Door has a limit of its own, but each
// of its servers counts alone, so at a number this small some tries slip
// past it. This rule is the one that holds.
export const ATTEMPT_LIMIT = 5;
export const ATTEMPT_WINDOW_MS = 60_000;

export type AttemptDecision =
  | { admit: true; hits: number[] }
  | { admit: false; retryAfterSeconds: number };

// hits holds the times of the tries already let in. A refused try is not
// added, so somebody who keeps trying is not pushed further back each time.
export function decideAttempt(hits: number[], nowMs: number): AttemptDecision {
  const live = hits.filter((t) => t > nowMs - ATTEMPT_WINDOW_MS).sort((a, b) => a - b);
  if (live.length >= ATTEMPT_LIMIT) {
    const frees = live[live.length - ATTEMPT_LIMIT] + ATTEMPT_WINDOW_MS;
    return { admit: false, retryAfterSeconds: Math.max(1, Math.ceil((frees - nowMs) / 1000)) };
  }
  return { admit: true, hits: [...live, nowMs] };
}
