import { NextResponse } from "next/server";
import { adminAuth } from "@/lib/firebase/admin";
import { promoteToCreativeIfApplied } from "@/lib/firestore/creative-role-server";
import { sendReceived } from "@/lib/mail/server";

export const runtime = "nodejs";

// The caller's uid comes only from a verified Firebase ID token, never from
// the request body, so nobody can promote an account other than their own
// by naming a different uid.
export async function POST(req: Request) {
  const authHeader = req.headers.get("authorization") ?? "";
  const match = authHeader.match(/^Bearer (.+)$/);
  if (!match) {
    return NextResponse.json(
      { error: "Missing Authorization: Bearer <idToken> header" },
      { status: 401 },
    );
  }

  let uid: string;
  try {
    const decoded = await adminAuth.verifyIdToken(match[1]);
    uid = decoded.uid;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid ID token";
    return NextResponse.json({ error: message }, { status: 401 });
  }

  // The form says so when it calls straight after a first Submit. Sign-in
  // calls this route too, as a self-heal, and must not announce an
  // application that arrived long ago.
  let justSubmitted = false;
  try {
    const body = await req.json();
    justSubmitted = body?.submitted === true;
  } catch {
    // No body is the normal case for the sign-in call.
  }

  try {
    const result = await promoteToCreativeIfApplied(uid);

    if (justSubmitted && result.outcome !== "no-user" && result.outcome !== "no-record") {
      // Never fails the request: sendReceived does not throw, and the
      // application is saved whether or not the email goes.
      const mail = await sendReceived(uid).catch((err) => {
        console.error(`[creative-role] received email threw for uid=${uid}`, err);
        return "failed" as const;
      });
      console.log(`[creative-role] uid=${uid} received email: ${mail}`);
    }

    if (result.outcome === "no-user") {
      return NextResponse.json(
        { error: "No user record found for this account" },
        { status: 404 },
      );
    }
    if (result.outcome === "no-record") {
      return NextResponse.json(
        { error: "This account has no application on file" },
        { status: 403 },
      );
    }

    return NextResponse.json({
      role: result.role,
      changed: result.outcome === "promoted",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Role switch failed";
    console.error(`[creative-role] uid=${uid} failed: ${message}`);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
