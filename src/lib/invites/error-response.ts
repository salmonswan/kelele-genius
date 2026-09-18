import "server-only";
import { NextResponse } from "next/server";
import { InviteRefusedError } from "./server";
import { EmailNotConfiguredError } from "./send-email";

export function inviteErrorResponse(err: unknown, action: string) {
  if (err instanceof InviteRefusedError) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
  if (err instanceof EmailNotConfiguredError) {
    console.error(`[invites] ${action} refused: email not configured`);
    return NextResponse.json({ error: err.message }, { status: 503 });
  }
  console.error(`[invites] ${action} failed`, err);
  return NextResponse.json(
    { error: "The invite could not be sent, so nothing was saved. Please try again." },
    { status: 500 },
  );
}
