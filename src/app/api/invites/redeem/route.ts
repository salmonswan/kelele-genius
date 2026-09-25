import { NextResponse } from "next/server";
import { verifyBearer } from "@/lib/auth/verify-request";
import { redeemInvite } from "@/lib/invites/server";
import { cameThroughFrontDoor } from "@/lib/invites/front-door";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!cameThroughFrontDoor(req, process.env)) {
    return NextResponse.json({ reason: "unknown" }, { status: 404 });
  }

  const who = await verifyBearer(req);
  if ("error" in who) return who.error;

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
    const decision = await redeemInvite(who.uid, code);
    if (decision.kind === "refuse") {
      return NextResponse.json({ reason: decision.reason }, { status: 400 });
    }
    return NextResponse.json({ granted: true });
  } catch (err) {
    console.error(`[invites] redeem failed uid=${who.uid}`, err);
    return NextResponse.json(
      { error: "We could not check your code just now. Please try again." },
      { status: 500 },
    );
  }
}
