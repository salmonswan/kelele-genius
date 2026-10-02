import { Timestamp, type Firestore } from "firebase-admin/firestore";
import { ATTEMPT_WINDOW_MS, decideAttempt } from "./attempt-limit";

const CLEANUP_AFTER_MS = 10 * 60_000;

export type Admission =
  | { admitted: true; count: number }
  | { admitted: false; count: number; retryAfterSeconds: number };

// One document per address, read and written in one transaction, so every
// copy of the app counts against the same number. Two tries that arrive
// together are run one after the other by Firestore. If it gives up under
// heavy contention it throws, and the caller refuses the try: a failure
// here never lets anyone in.
//
// The database and the clock are arguments so a test can use the emulator
// and move time itself.
export async function admitAttempt(db: Firestore, key: string, nowMs: number): Promise<Admission> {
  const ref = db.collection("inviteAttempts").doc(key);
  return db.runTransaction(async (tx) => {
    const stored: unknown = (await tx.get(ref)).data()?.hits;
    const hits = Array.isArray(stored)
      ? stored.filter((t): t is number => typeof t === "number" && Number.isFinite(t))
      : [];
    const decision = decideAttempt(hits, nowMs);
    if (!decision.admit) {
      const live = hits.filter((t) => t > nowMs - ATTEMPT_WINDOW_MS).length;
      return { admitted: false, count: live, retryAfterSeconds: decision.retryAfterSeconds };
    }
    // expiresAt is for the time-to-live cleanup only. The limit does not
    // depend on the cleanup ever running.
    tx.set(ref, {
      hits: decision.hits,
      expiresAt: Timestamp.fromMillis(nowMs + CLEANUP_AFTER_MS),
    });
    return { admitted: true, count: decision.hits.length };
  });
}
