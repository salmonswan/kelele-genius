import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/verify-request";
import { skillsList } from "@/lib/constants";
import { parseExpected, parsePowers } from "@/lib/people/decide";
import { setPowers } from "@/lib/people/server";

export const runtime = "nodejs";

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ uid: string }> },
) {
  const admin = await requireAdmin(req);
  if ("error" in admin) return admin.error;
  const { uid } = await params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    body = null;
  }
  const change = parsePowers(body, skillsList);
  if (!change) {
    return NextResponse.json(
      { error: "Send the admin switch and a list of known categories." },
      { status: 400 },
    );
  }

  try {
    const decision = await setPowers(admin.uid, uid, change, parseExpected(body));
    if (!decision.ok) {
      console.warn(`[people] refused caller=${admin.uid} target=${uid} status=${decision.status}`);
      return NextResponse.json({ error: decision.error }, { status: decision.status });
    }
    // No name or email in the log, only ids and the new values.
    console.log(
      `[people] powers set caller=${admin.uid} target=${uid} isAdmin=${change.isAdmin} categories=${JSON.stringify(change.reviewCategories)}`,
    );
    return NextResponse.json(decision.change);
  } catch (err) {
    console.error(`[people] set failed caller=${admin.uid} target=${uid}`, err);
    return NextResponse.json(
      { error: "Could not save the change. Please try again." },
      { status: 500 },
    );
  }
}
