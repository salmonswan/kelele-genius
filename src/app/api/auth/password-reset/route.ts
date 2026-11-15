import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { admitAttempt } from "@/lib/invites/attempts";
import { attemptKey } from "@/lib/invites/client-key";
import { inviteSource } from "@/lib/invites/source";
import { refuseSource } from "@/lib/invites/gate";
import { sendResetLink } from "@/lib/mail/reset-server";

export const runtime = "nodejs";

const BUSY = "We could not send a link just now. Please try again.";

// No sign-in needed: the person has forgotten their password. The reply is
// the same whether or not an account uses the address, so this route
// cannot be used to find out who has an account.
export async function POST(req: Request) {
  const source = inviteSource(req, process.env);
  if (!source.ok) return refuseSource(source);

  let email: unknown;
  try {
    ({ email } = await req.json());
  } catch {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  const trimmed = typeof email === "string" ? email.trim() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) || trimmed.length > 320) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  // Five tries a minute per caller, counted apart from the invite codes so
  // that one never uses up the other.
  const key = `reset_${attemptKey(source.address)}`;
  try {
    const result = await admitAttempt(adminDb, key, Date.now());
    console.log(`[reset] attempt key=${key.slice(0, 18)} ${result.admitted ? "admitted" : "refused"} n=${result.count}`);
    if (!result.admitted) {
      return NextResponse.json(
        { error: "Too many tries. Please wait a minute and try again." },
        { status: 429, headers: { "Retry-After": String(result.retryAfterSeconds) } },
      );
    }
  } catch (err) {
    console.error(`[reset] attempt count failed key=${key.slice(0, 18)}`, err);
    return NextResponse.json({ error: BUSY }, { status: 503 });
  }

  try {
    await sendResetLink(trimmed.toLowerCase());
  } catch (err) {
    // Logged and not shown: an error here would only ever happen for an
    // address that has an account, so showing it would give that away.
    console.error("[reset] route failed", err);
  }
  return NextResponse.json({ sent: true });
}
