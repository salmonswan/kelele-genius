import "server-only";
import { NextResponse } from "next/server";
import { InviteRefusedError, InviteSentButNotSavedError } from "./server";
import { EmailNotConfiguredError } from "./send-email";

export function inviteErrorResponse(err: unknown, action: string) {
  if (err instanceof InviteRefusedError) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
  if (err instanceof EmailNotConfiguredError) {
    console.error(`[invites] ${action} refused: email not configured`);
    return NextResponse.json({ error: err.message }, { status: 503 });
  }
  if (err instanceof InviteSentButNotSavedError) {
    console.error(`[invites] ${action} sent but not saved invite=${err.inviteId.slice(0, 12)}`);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
  console.error(`[invites] ${action} failed`, err);
  return NextResponse.json(
    { error: "The invite could not be sent, so nothing was saved. Please try again." },
    { status: 500 },
  );
}
