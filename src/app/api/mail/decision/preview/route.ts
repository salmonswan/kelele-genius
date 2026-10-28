import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/verify-request";
import { isDecisionKind } from "@/lib/mail/decision";
import { previewDecision } from "@/lib/mail/decision-server";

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
  const { creatorId, kind, feedback } = body;
  if (typeof creatorId !== "string" || !creatorId || !isDecisionKind(kind)) {
    return NextResponse.json({ error: "Say which application and which email." }, { status: 400 });
  }

  try {
    const result = await previewDecision(admin.uid, creatorId, kind, typeof feedback === "string" ? feedback : "");
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ to: result.to, subject: result.subject, body: result.body, unknown: result.unknown });
  } catch (err) {
    console.error(`[mail] preview failed creator=${creatorId} kind=${kind}`, err);
    return NextResponse.json({ error: "Could not prepare the email. Please try again." }, { status: 500 });
  }
}
