import "server-only";
import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";

// The uid always comes from a verified ID token, never from the body, so
// nobody can act as another account by naming its uid.
export async function verifyBearer(
  req: Request,
): Promise<{ uid: string } | { error: NextResponse }> {
  const match = (req.headers.get("authorization") ?? "").match(/^Bearer (.+)$/);
  if (!match) {
    return { error: NextResponse.json({ error: "Please sign in first." }, { status: 401 }) };
  }
  try {
    const decoded = await adminAuth.verifyIdToken(match[1]);
    return { uid: decoded.uid };
  } catch (err) {
    console.error("[auth] ID token rejected", err instanceof Error ? err.message : err);
    return { error: NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401 }) };
  }
}

// Same check the Firestore rules make: isAdmin on users/{uid}, or the old
// role "admin" for records the migration has not moved yet. A reviewer is
// deliberately not enough here: invites and powers are admin matters.
export async function requireAdmin(
  req: Request,
): Promise<{ uid: string } | { error: NextResponse }> {
  const who = await verifyBearer(req);
  if ("error" in who) return who;
  const snap = await adminDb.collection("users").doc(who.uid).get();
  const data = snap.data();
  if (data?.isAdmin !== true && data?.role !== "admin") {
    return { error: NextResponse.json({ error: "Only admins can do this." }, { status: 403 }) };
  }
  return who;
}
