import "server-only";
import { EmailClient } from "@azure/communication-email";

export class EmailNotConfiguredError extends Error {
  constructor() {
    super("Invite email is not set up yet. AZURE_EMAIL_CONNECTION_STRING or INVITE_SENDER_ADDRESS is missing.");
  }
}

// Throws on every failure. The caller writes the invite only after this
// returns, so a failed send never leaves an invite nobody received.
export async function sendInviteEmail(
  to: string,
  content: { subject: string; plainText: string; html: string },
): Promise<void> {
  const connectionString = process.env.AZURE_EMAIL_CONNECTION_STRING;
  const senderAddress = process.env.INVITE_SENDER_ADDRESS;
  if (!connectionString || !senderAddress) throw new EmailNotConfiguredError();

  const client = new EmailClient(connectionString);
  const poller = await client.beginSend({
    senderAddress,
    content,
    recipients: { to: [{ address: to }] },
  });
  const result = await poller.pollUntilDone();
  if (result.status !== "Succeeded") {
    throw new Error(`Azure email status ${result.status}: ${result.error?.message ?? "no detail"}`);
  }
  console.log(`[invites] email sent id=${result.id}`);
}
