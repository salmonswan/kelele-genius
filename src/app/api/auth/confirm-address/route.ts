import { NextResponse } from "next/server";
import { verifyBearer } from "@/lib/auth/verify-request";
import { sendConfirmLink } from "@/lib/mail/confirm-server";

export const runtime = "nodejs";

// Emails the caller a link that confirms the address on their own account.
// The uid comes from the verified token, so nobody can send one for, or to,
// somebody else.
export async function POST(req: Request) {
  const who = await verifyBearer(req);
  if ("error" in who) return who.error;
  try {
    const result = await sendConfirmLink(who.uid);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ sent: !result.already, already: result.already });
  } catch (err) {
    console.error(`[confirm] route failed uid=${who.uid}`, err);
    return NextResponse.json({ error: "The link could not be sent. Please try again." }, { status: 500 });
  }
}
