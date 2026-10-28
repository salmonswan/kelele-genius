import "server-only";
import { EmailClient } from "@azure/communication-email";
import { isEmailAllowed } from "@/lib/invites/allowlist";

export class EmailNotConfiguredError extends Error {
  constructor() {
    super("Email is not set up yet. AZURE_EMAIL_CONNECTION_STRING or the sender address is missing.");
  }
}

// Thrown when the allow list does not hold the address. On staging the list
// holds only test addresses, so a test can never write to a real person.
export class MailRefusedError extends Error {
  constructor() {
    super("This address is not on the allow list for this site, so nothing was sent.");
  }
}

// Replies reach a person. The sender address is not read by anyone.
const DEFAULT_REPLY_TO = "genius@kelelecollective.org";

/**
 * Sends one email. Throws on every failure, so a caller can never mistake a
 * failed send for a sent one.
 *
 * `wait` false returns as soon as Azure has accepted the email, without
 * waiting for it to be handed on. That is right for an email sent as a side
 * effect of something a person is waiting on, such as Submit.
 */
export async function sendMail({
  to,
  content,
  wait = true,
  checkAllowlist = true,
}: {
  to: string;
  content: { subject: string; plainText: string; html: string };
  wait?: boolean;
  checkAllowlist?: boolean;
}): Promise<{ id: string }> {
  const connectionString = process.env.AZURE_EMAIL_CONNECTION_STRING;
  const senderAddress = process.env.MAIL_SENDER_ADDRESS || process.env.INVITE_SENDER_ADDRESS;
  if (!connectionString || !senderAddress) throw new EmailNotConfiguredError();
  if (checkAllowlist && !isEmailAllowed(to, process.env.INVITE_EMAIL_ALLOWLIST)) {
    throw new MailRefusedError();
  }

  const client = new EmailClient(connectionString);
  const poller = await client.beginSend({
    senderAddress,
    content,
    recipients: { to: [{ address: to }] },
    replyTo: [{ address: process.env.MAIL_REPLY_TO || DEFAULT_REPLY_TO }],
  });
  if (!wait) {
    const started = poller.getOperationState();
    if (started.status === "failed" || started.status === "canceled") {
      throw new Error(`Azure email status ${started.status}: ${started.error?.message ?? "no detail"}`);
    }
    const id = poller.getResult()?.id ?? "";
    console.log(`[mail] accepted id=${id || "pending"}`);
    return { id };
  }
  const result = await poller.pollUntilDone();
  if (result.status !== "Succeeded") {
    throw new Error(`Azure email status ${result.status}: ${result.error?.message ?? "no detail"}`);
  }
  console.log(`[mail] sent id=${result.id}`);
  return { id: result.id };
}
