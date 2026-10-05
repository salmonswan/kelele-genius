import "server-only";
import { EmailNotConfiguredError, sendMail } from "@/lib/mail/send";

export { EmailNotConfiguredError };

// Throws on every failure. The caller writes the invite only after this
// returns, so a failed send never leaves an invite nobody received. The
// caller has already checked the allow list and words its own refusal, so
// the check is not repeated here.
export async function sendInviteEmail(
  to: string,
  content: { subject: string; plainText: string; html: string },
): Promise<void> {
  await sendMail({ to, content, checkAllowlist: false });
}
