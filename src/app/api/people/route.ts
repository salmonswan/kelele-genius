import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/verify-request";
import { listPeople } from "@/lib/people/server";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const admin = await requireAdmin(req);
  if ("error" in admin) return admin.error;
  try {
    return NextResponse.json({ people: await listPeople() });
  } catch (err) {
    console.error("[people] list failed", err);
    return NextResponse.json(
      { error: "Could not load accounts. Please try again." },
      { status: 500 },
    );
  }
}
