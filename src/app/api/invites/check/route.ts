import { NextResponse } from "next/server";
import { checkInvite } from "@/lib/invites/server";
import { inviteSource } from "@/lib/invites/source";
import { countAttempt, refuseSource } from "@/lib/invites/gate";

export const runtime = "nodejs";

// No sign-in needed. The person checking a code has no account yet, so
// this route only reads the invite and never writes it.
export async function POST(req: Request) {
  const source = inviteSource(req, process.env);
  if (!source.ok) return refuseSource(source);

  let code: unknown;
  try {
    ({ code } = await req.json());
  } catch {
    return NextResponse.json({ reason: "unknown" }, { status: 400 });
  }
  if (typeof code !== "string") {
    return NextResponse.json({ reason: "unknown" }, { status: 400 });
  }

  // Counted only once there is a code to try. A broken body costs no
  // database work, so it uses none of the allowance.
  const refused = await countAttempt(source.address);
  if (refused) return refused;

  try {
    const result = await checkInvite(code);
    if (!result.ok) {
      return NextResponse.json({ reason: result.reason }, { status: 400 });
    }
    return NextResponse.json({ valid: true });
  } catch (err) {
    console.error("[invites] check failed", err);
    return NextResponse.json(
      { error: "We could not check your code just now. Please try again." },
      { status: 500 },
    );
  }
}
