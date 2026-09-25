import { NextResponse } from "next/server";
import { checkInvite } from "@/lib/invites/server";
import { cameThroughFrontDoor } from "@/lib/invites/front-door";

export const runtime = "nodejs";

// No sign-in needed. The person checking a code has no account yet, so
// this route only reads and never writes.
export async function POST(req: Request) {
  if (!cameThroughFrontDoor(req, process.env)) {
    return NextResponse.json({ reason: "unknown" }, { status: 404 });
  }

  let code: unknown;
  try {
    ({ code } = await req.json());
  } catch {
    return NextResponse.json({ reason: "unknown" }, { status: 400 });
  }
  if (typeof code !== "string") {
    return NextResponse.json({ reason: "unknown" }, { status: 400 });
  }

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
