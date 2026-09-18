import { formatInviteCode } from "./code";

export function inviteEmailContent({
  code,
  siteUrl,
  expiresAt,
}: {
  code: string;
  siteUrl: string;
  expiresAt: Date;
}) {
  const shown = formatInviteCode(code);
  const link = `${siteUrl.replace(/\/+$/, "")}/apply?code=${shown}`;
  // The audience is in Uganda, so the date is Kampala time, not UTC.
  const expires = expiresAt.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Kampala",
  });

  const subject = "Your invitation to join Kelele as a creator";

  const plainText = [
    "Hello,",
    "",
    "You are invited to join Kelele Collective as a creator.",
    "",
    `Your invite code is: ${shown}`,
    "",
    `Start your application here: ${link}`,
    "",
    `The code works once and expires on ${expires}.`,
    "",
    "Kelele Collective",
  ].join("\n");

  const html = `<!doctype html>
<html><body style="font-family:Arial,sans-serif;color:#1a1a1a;line-height:1.5">
<p>Hello,</p>
<p>You are invited to join Kelele Collective as a creator.</p>
<p>Your invite code is:</p>
<p style="font-size:24px;font-weight:bold;letter-spacing:2px">${shown}</p>
<p><a href="${link}" style="display:inline-block;padding:12px 20px;background:#E8547C;color:#fff;text-decoration:none;border-radius:8px">Start your application</a></p>
<p style="font-size:13px;color:#555">The code works once and expires on ${expires}. If the button does not work, open this address: ${link}</p>
<p>Kelele Collective</p>
</body></html>`;

  return { subject, plainText, html };
}
