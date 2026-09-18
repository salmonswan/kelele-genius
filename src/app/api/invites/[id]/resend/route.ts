import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/verify-request";
import { cancelInvite, createAndSendInvite, inviteEmailFor } from "@/lib/invites/server";
import { inviteErrorResponse } from "@/lib/invites/error-response";

export const runtime = "nodejs";

// Send the new invite first, then cancel the old one. If the send fails, the
// old invite still works, so the creator is never left with no valid code.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(req);
  if ("error" in admin) return admin.error;
  const { id } = await params;

  const email = await inviteEmailFor(id).catch((err) => {
    console.error(`[invites] resend lookup failed invite=${id.slice(0, 12)}`, err);
    return null;
  });
  if (!email) return NextResponse.json({ error: "That invite no longer exists." }, { status: 404 });

  let created: { id: string; code: string };
  try {
    created = await createAndSendInvite(email, admin.uid);
  } catch (err) {
    return inviteErrorResponse(err, "resend");
  }

  // "not-waiting" is normal for an expired or used invite: its code is
  // already dead. Only "failed" means an old code may still work.
  const old = await cancelInvite(id).catch((err) => {
    console.error(`[invites] resend could not cancel old invite=${id.slice(0, 12)}`, err);
    return "failed" as const;
  });
  return NextResponse.json({ ...created, old });
}
