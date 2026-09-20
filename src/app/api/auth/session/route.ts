import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { adminAuth } from "@/lib/firebase/admin";
import { promoteToCreativeIfApplied } from "@/lib/firestore/creative-role-server";
import { SESSION_COOKIE } from "@/lib/auth/session-cookie";

export const runtime = "nodejs";

const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;

export async function POST(req: Request) {
  try {
    const { idToken } = (await req.json()) as { idToken?: string };
    if (!idToken) {
      return NextResponse.json({ error: "Missing idToken" }, { status: 400 });
    }

    const sessionCookie = await adminAuth.createSessionCookie(idToken, {
      expiresIn: FIVE_DAYS_MS,
    });

    const store = await cookies();
    store.set({
      name: SESSION_COOKIE,
      value: sessionCookie,
      maxAge: FIVE_DAYS_MS / 1000,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    });

    // Self-heal: anyone who applied but whose switch to "creative" failed
    // at submit time (a dropped request, a stale tab) gets caught here on
    // the next sign-in. This must never fail the sign-in itself.
    try {
      const decoded = await adminAuth.verifyIdToken(idToken);
      await promoteToCreativeIfApplied(decoded.uid);
    } catch (err) {
      console.error("[creative-role] self-heal on sign-in failed", err);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Session failed";
    return NextResponse.json({ error: message }, { status: 401 });
  }
}
