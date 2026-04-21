import { NextResponse } from "next/server";
import { cookies } from "next/headers";

export const runtime = "nodejs";

const SESSION_COOKIE = "__kelele_session";

export async function POST() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  return NextResponse.json({ ok: true });
}
