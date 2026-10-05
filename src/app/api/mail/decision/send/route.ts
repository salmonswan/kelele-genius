import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/verify-request";
import { isDecisionKind } from "@/lib/mail/decision";
import { sendDecision } from "@/lib/mail/decision-server";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const admin = await requireAdmin(req);
  if ("error" in admin) return admin.error;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) ?? {};
  } catch {
    body = {};
  }
  const { creatorId, kind, subject, body: text } = body;
  if (typeof creatorId !== "string" || !creatorId || !isDecisionKind(kind)) {
    return NextResponse.json({ error: "Say which application and which email." }, { status: 400 });
  }
  if (typeof subject !== "string" || typeof text !== "string") {
    return NextResponse.json({ error: "Send the subject and the text of the email." }, { status: 400 });
  }

  try {
    const result = await sendDecision(admin.uid, creatorId, kind, subject, text);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ sentAt: result.sentAt });
  } catch (err) {
    console.error(`[mail] send failed creator=${creatorId} kind=${kind}`, err);
    return NextResponse.json({ error: "The email could not be sent. Please try again." }, { status: 500 });
  }
}
