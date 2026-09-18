import { NextResponse } from "next/server";
import { verifyBearer } from "@/lib/auth/verify-request";
import { hasApplyGrant } from "@/lib/invites/server";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const who = await verifyBearer(req);
  if ("error" in who) return who.error;
  try {
    return NextResponse.json({ granted: await hasApplyGrant(who.uid) });
  } catch (err) {
    console.error(`[invites] grant check failed uid=${who.uid}`, err);
    return NextResponse.json({ error: "Could not check your invite." }, { status: 500 });
  }
}
