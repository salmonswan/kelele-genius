import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/verify-request";
import { cancelInvite } from "@/lib/invites/server";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(req);
  if ("error" in admin) return admin.error;
  const { id } = await params;
  try {
    const result = await cancelInvite(id);
    if (result === "missing") return NextResponse.json({ error: "That invite no longer exists." }, { status: 404 });
    if (result === "not-waiting") return NextResponse.json({ error: "Only a waiting invite can be cancelled." }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(`[invites] cancel failed invite=${id.slice(0, 12)}`, err);
    return NextResponse.json({ error: "Could not cancel the invite. Please try again." }, { status: 500 });
  }
}
