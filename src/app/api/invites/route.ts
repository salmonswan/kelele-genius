import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/verify-request";
import { createAndSendInvite } from "@/lib/invites/server";
import { inviteErrorResponse } from "@/lib/invites/error-response";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const admin = await requireAdmin(req);
  if ("error" in admin) return admin.error;

  let email: unknown;
  try {
    ({ email } = await req.json());
  } catch {
    return NextResponse.json({ error: "Enter an email address." }, { status: 400 });
  }
  if (typeof email !== "string" || !email.trim()) {
    return NextResponse.json({ error: "Enter an email address." }, { status: 400 });
  }

  try {
    return NextResponse.json(await createAndSendInvite(email, admin.uid));
  } catch (err) {
    return inviteErrorResponse(err, "send");
  }
}
