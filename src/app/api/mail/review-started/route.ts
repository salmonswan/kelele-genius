import { NextResponse } from "next/server";
import { verifyBearer } from "@/lib/auth/verify-request";
import { announceReviewStarted } from "@/lib/mail/progress-server";

export const runtime = "nodejs";

// Called by the review screen after a reviewer saves a score sheet. The
// server checks the sheet exists before writing to anyone, so calling this
// by hand achieves nothing.
export async function POST(req: Request) {
  const who = await verifyBearer(req);
  if ("error" in who) return who.error;

  let creatorId: unknown;
  try {
    ({ creatorId } = await req.json());
  } catch {
    creatorId = null;
  }
  if (typeof creatorId !== "string" || !creatorId) {
    return NextResponse.json({ error: "Say which application." }, { status: 400 });
  }

  try {
    const result = await announceReviewStarted(who.uid, creatorId);
    if (result === "missing") return NextResponse.json({ error: "That application no longer exists." }, { status: 404 });
    if (result === "refused") return NextResponse.json({ error: "Save a score sheet on this application first." }, { status: 403 });
    return NextResponse.json({ result });
  } catch (err) {
    console.error(`[mail] review-started failed creator=${creatorId} uid=${who.uid}`, err);
    return NextResponse.json({ error: "Could not send the email." }, { status: 500 });
  }
}
