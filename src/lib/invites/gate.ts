import "server-only";
import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { admitAttempt } from "./attempts";
import { attemptKey } from "./client-key";
import type { InviteSource } from "./source";

const BUSY = "We could not check your code just now. Please try again.";

// A request that did not come the trusted way gets the same 404 a missing
// page would, so the container app's own address gives nothing away. A
// server that is set up wrong says so in the log and answers 503.
export function refuseSource(source: Extract<InviteSource, { ok: false }>): NextResponse {
  if (source.status === 404) {
    return NextResponse.json({ reason: "unknown" }, { status: 404 });
  }
  console.error(`[invites] source refused: ${source.why}`);
  return NextResponse.json({ error: BUSY }, { status: 503 });
}

// Null means the try may go on. Anything else is the answer to send.
// The log line is what the normal-use test counts, so it names the key's
// first characters, never the address and never the code.
export async function countAttempt(address: string): Promise<NextResponse | null> {
  const key = attemptKey(address);
  try {
    const result = await admitAttempt(adminDb, key, Date.now());
    console.log(
      `[invites] attempt key=${key.slice(0, 12)} ${result.admitted ? "admitted" : "refused"} n=${result.count}`,
    );
    if (result.admitted) return null;
    return NextResponse.json(
      { reason: "rate-limited" },
      { status: 429, headers: { "Retry-After": String(result.retryAfterSeconds) } },
    );
  } catch (err) {
    console.error(`[invites] attempt count failed key=${key.slice(0, 12)}`, err);
    return NextResponse.json({ error: BUSY }, { status: 503 });
  }
}
