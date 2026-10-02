# Invite-only creator applications

Date: 2026-09-18. Status: design approved in chat, awaiting spec review.

## Goal

Only people an admin has invited can apply to be listed as a creator.
Anyone can still sign up and browse creators without an invite.

## Decisions made

- The invite controls the creator application only. Ordinary sign-up is
  unchanged.
- The site emails the invite itself, through Azure Communication Services
  Email.
- An invite code works once, for whichever signed-in account uses it
  first. It is not tied to the email it was sent to.
- An unused invite expires 30 days after it was sent.
- The first step of the application is "Enter your invite code". The link
  in the email fills it in.
- Creators without an invite see a short message. There is no request
  form.
- No contact address exists yet. The message shows one only once it is set
  in the CMS.

## What the creator sees

1. An email saying they are invited to join Kelele as a creator. It shows
   the code (for example `KMX7-H4QP`), a button linking to
   `/apply?code=KMX7-H4QP`, and the expiry date.
2. Signed out, `/apply` shows one screen: the invite code (already filled
   in from the link), full name, email and password. Signing up and using
   the code happen together, from a single "Continue to application"
   button. Signed in already, that same code and its check are unneeded;
   see step 4.
3. The screen checks the code first, before creating anything: a wrong,
   used, expired or cancelled code gets a plain message naming which one
   it is, and no account is made.
4. Once the code checks out, the account is created, then the code is
   spent on it. If someone else used the code in the moments between, the
   account still exists (that is a normal account, not an error state) and
   the message says so plainly, with a note to ask for a new code.
   Signed-in visitors with no account-creation step to run instead see
   "Enter your invite code" on its own, and the same checks apply.
5. The rest of the application works as it does today.

An account that already has permission to apply skips the code step. That
covers someone who used a code and left before finishing, and anyone
signed in who joined through the one-screen flow above.

Without a code, `/apply` shows the join screen (or, once signed in, the
code step) with an empty box, plus the note that joining as a creator is
by invite. The "I'm a creator" card on the sign-in screen shows the same
note.

## What gets stored

### `invites/{id}` (Firestore)

| Field | Meaning |
|---|---|
| `codeHash` | SHA-256 of the normalised code. The code itself is never stored. |
| `email` | Address the invite was sent to. |
| `createdBy` | Admin uid who sent it. |
| `createdAt` | When it was sent. |
| `expiresAt` | `createdAt` plus 30 days. |
| `status` | `waiting`, `used` or `cancelled`. Expired is worked out from `expiresAt`, not stored. |
| `usedBy`, `usedAt` | Account that used it, and when. |

The document id is the code hash, so a code check is a direct read with no
query.

Rules: admins read. Nobody writes from the client. Only the server writes,
through the Admin SDK.

### `applyGrants/{uid}` (Firestore)

One small document per account allowed to apply: `inviteId` and
`grantedAt`.

Rules: the owner and admins read. Nobody writes from the client.

### Creator create rule

The existing non-admin create branch on `creators/{id}` gains one
condition: `exists(/databases/$(database)/documents/applyGrants/$(request.auth.uid))`.
The admin branch, updates and every read are unchanged. So listed
creators, applications waiting for review, profile edits and
admin-created creators are unaffected.

## Using up a code

`POST /api/invites/check`, body `{ code }`, no sign-in needed. Reads only,
never writes: it runs the exact same decision as redeem below, so a code
that checks out here is a code that will actually redeem afterward. It
returns `{ valid: true }` for a waiting, unexpired code, or 400 `{ reason }`
naming why not. The join screen calls this before it creates an account, so
a bad code never leaves behind an account with nothing to show for it.

`POST /api/invites/redeem`, with a Firebase ID token in the `Authorization`
header and `{ code }` in the body. The uid comes only from the verified
token.

1. Normalise the code: strip spaces and dashes, uppercase it.
2. Hash it, then read `invites/{hash}` and `applyGrants/{uid}` inside one
   Firestore transaction.
3. If the account already has a grant, return success and leave the
   invite alone.
4. Missing, `used`, `cancelled` or expired: return 400 with a reason
   (`unknown`, `used`, `cancelled`, `expired`) and change nothing.
5. Otherwise set the invite to `used` with `usedBy` and `usedAt`, and
   create `applyGrants/{uid}`, in the same transaction.

The transaction stops two people using the same code at the same moment.
Only one of them commits.

`GET /api/invites/grant` (same token header) tells the application page
whether to skip the code step.

## Admin side

A new "Invites" tab on the admin page.

- **Send:** an email box and a Send button. The server makes a code, sends
  the email, then writes the invite. If the email fails, nothing is
  written and the admin sees the failure. There is never an invite that
  nobody received.
- **Just sent:** the new code shows once, with a Copy button, so an admin
  can also pass it on by WhatsApp. It cannot be shown again later, because
  only the hash is stored.
- **List:** every invite with its state (Waiting, Used by whom and when,
  Expired, Cancelled), newest first.
- **Cancel** a waiting invite.
- **Resend:** cancels the old invite and sends a new code to the same
  address.

Server routes, admin only, checked against the caller's `users/{uid}` role:

- `POST /api/invites` with `{ email }`: send.
- `POST /api/invites/{id}/cancel`.
- `POST /api/invites/{id}/resend`.

The list is read directly from Firestore, which the admin read rule
allows.

Every route logs failures with the invite id, never the code, and returns
a message the admin page shows.

## Codes

- 8 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`. That leaves out
  0/O, 1/I/L. Shown as `XXXX-XXXX`.
- Made with `crypto.randomInt`.
- 31^8 is about 850 billion. Combined with the rate limit below, guessing
  is not practical.

## Email

- Sent with `@azure/communication-email` from the server only.
- Sender address like `invites@kelelecollective.org`, on a domain verified
  in Azure with the SPF and DKIM records Azure provides.
- The connection string lives in `pass` at
  `kelele/azure/email-connection-string`, and on the server in the app's
  env file, listed in the service's `environment:` block. It is never in
  the repo or in a build argument.
- The email is short, plain HTML plus a text version. It comes from
  Kelele Collective, not a named admin, and holds the code, the button,
  and the expiry date.
- The link uses the site's own public URL, so staging emails point at
  staging.
- **Staging safety:** sending needs `INVITE_EMAIL_ALLOWLIST` set on every
  server. Staging lists test addresses. Production sets `*`. A missing
  setting refuses every send, so a forgotten line cannot email a real
  creator from staging.
- If the connection string is missing, the Send button's route returns a
  clear "email is not configured" error. It never pretends to send.

## Rate limit

- **Superseded on Azure**: the limit is now counted by the app. See
  `2026-10-02-invite-attempt-limit-design.md`. The nginx notes below
  describe the Contabo server.
- **Pending**: nginx on both site vhosts should add `location =
  /api/invites/check` to the same `limit_req` zone `/api/invites/redeem`
  already uses, so the two share one budget (roughly 5 a minute per
  address with a small burst, answering 429), not shared with anything
  else outside these two routes. As of this writing that vhost change has
  not been made on either server, so `/api/invites/check` currently has no
  rate limit at all: it needs no sign-in, and any request costs one
  Firestore read. This must land before the join screen ships to
  `develop`.
- A normal creator spends 2 or 3 calls against that shared budget: one
  check, one redeem, plus a retry if they mistype the code once.
- The application page shows a plain "too many tries, wait a minute"
  message on 429.
- Test both halves:
  - Abuse: 20 fast wrong codes, confirm 429s.
  - Normal use: a real creator who mistypes twice, then enters the right
    code and finishes the application, sees no 429. Count the real calls
    in the access log.

## Sign-in return path

`/login` and `/signup` accept `?next=`, passed through the existing
`resolveRedirectTarget` so it cannot send anyone off the site. A signed-out
visitor with an existing account uses the join screen's own "Already have
an account? Sign in" link, which passes `next=/apply?code=...`.

## Contact address

A new Directus singleton `site_settings` with one field,
`creator_contact_email`, built by `scripts/cms-schema.mjs` like everything
else. The public role can read it.

The invite-only note shows "Contact {address}" only when the field is set.
Empty means the note has no contact line. It never shows a placeholder.

## Testing

Unit (vitest):

- Code generator: length, alphabet, format.
- Code normalising: dashes, spaces, lower case.
- Redeem decision (pure function): good code, unknown, used, cancelled,
  expired, already granted.
- Email allow list.
- `next=` handling reuses the existing redirect guard tests.

Rules, against the staging Firebase project (the repo has no emulator
set up), using test accounts that are deleted afterwards:

- A signed-in account without a grant cannot create a creator record.
- An account with a grant can.
- A client cannot write `invites` or `applyGrants`.
- A non-admin cannot read `invites`.

End to end on staging, in a real browser:

- Admin sends an invite to an allow-listed address, and the email
  arrives with a working link.
- Signed-out creator opens the link, signs up, returns to the code step
  with the code filled in, and finishes an application.
- The same code used again is refused with "already used".
- Cancelled and expired codes are refused with the right message.
- Uninvited creator sees the note, both with and without the CMS contact
  field set.
- Two sessions submit the same code at once, and only one gets a grant.
- Rate limit, both halves as above.
- Existing pending applicant can still edit their application.

Not covered: delivery to real inboxes outside the allow list, and spam
placement at providers other than the test mailbox.

## Needs from the owner before email can go live

- An Azure subscription with billing.
- Access to the kelelecollective.org DNS, to add Azure's records.

Everything else can be built and tested on staging first. The Send route
reports "email is not configured" until the connection string exists.

## Out of scope

- A request-an-invite form.
- Tying an invite to one email address.
- Directus using Azure for its own emails. It is possible later through
  Azure's SMTP option.
- The code travels in the link, so it appears in the server's access log
  and the browser history. Accepted: it works once, expires, and the log
  is readable by root only.
- Removing the old public application path for people who already have a
  creator record. They are unaffected by design.
