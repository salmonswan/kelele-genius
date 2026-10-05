import { NextResponse } from "next/server";
import { timingSafeEqualString } from "@/lib/timing-safe-equal";
import { sendReapplyReminders } from "@/lib/mail/progress-server";

export const runtime = "nodejs";

// Run once a day by a scheduled job, which proves itself with CRON_SECRET.
// There is no setting that means open: a server without the secret answers
// 503, so a missing setting cannot leave this callable by anyone.
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  if (!secret) {
    console.error("[reminder] CRON_SECRET is not set, so the daily run is off");
    return NextResponse.json({ error: "Not set up." }, { status: 503 });
  }
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!given || !timingSafeEqualString(given, secret)) {
    return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  }
  try {
    return NextResponse.json(await sendReapplyReminders());
  } catch (err) {
    console.error("[reminder] run failed", err);
    return NextResponse.json({ error: "The run failed." }, { status: 500 });
  }
}
