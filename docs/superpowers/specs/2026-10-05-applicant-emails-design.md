# Emails to applicants

Written 2026-10-05. Agreed with the owner in conversation between
2026-10-02 and 2026-10-05.

## Why

Today the app sends one email, the invite. Three things follow from that:

- Nobody confirms their email address, so a decision could be sent to a
  wrong address, or to a stranger's.
- An applicant learns their result only by signing in and looking. For
  "Not Yet" the admin screen builds the letter and opens it in the admin's
  own mail program to send by hand.
- An applicant hears nothing between sending the application and the
  decision.

## What success looks like

- Every application comes from an address its owner has confirmed.
- An applicant is told by email when the application is received, when a
  reviewer starts on it, and what was decided, with the feedback.
- No admin sends an email by hand, and no applicant gets a decision that
  a person has not read first.
- Editors change the wording in the CMS, with no release.

## Decisions made with the owner

1. A confirmed address is needed to apply. Signing up and browsing need
   none.
2. Using an invite code confirms the address at once, when the account's
   address is the one the invite was sent to. When the two differ, the
   code still works, and the person confirms their own address by a link
   before they can submit.
3. A decision email is shown to the admin, who can edit it and presses
   Send. Nothing about a decision is sent by itself.
4. Five moments send an email: application received, a reviewer has
   started, the decision, a profile published or taken down apart from a
   decision, and a reminder when the person may apply again.
5. The wording lives in the CMS.

## The five emails

| Email | When | Sent how |
|---|---|---|
| Received | The application is first submitted | By itself |
| Review started | The first score sheet is saved on it | By itself, once |
| Decision | Verified, Emerging, Not Yet or Rejected | Admin reads, edits, sends |
| Published or taken down | An admin changes visibility apart from a decision | Admin reads, edits, sends |
| Reapply reminder | The day a Not Yet applicant may apply again | By itself, once |

These five need nine templates, since the decision and the visibility
emails have one per outcome: `received`, `review_started`,
`decision_verified`, `decision_emerging`, `decision_not_yet`,
`decision_rejected`, `visibility_published`, `visibility_hidden`, and
`reapply_reminder`. Plus `confirm_address` for the confirmation link.
That makes ten.

An email goes to the address on the applicant's account.

This was first written as "the address in the private contact record". It
changed during the build, on 2026-10-05, because the two are different
things. The contact email is whatever the creator types for clients, and
nobody confirms it. The account's address is the one decision 1 confirms.
Sending a decision to the contact email would have confirmed one address
and written to another. A record with no account behind it falls back to
the contact email, which is all there is.

## Wording in the CMS

A new Directus collection, `email_templates`: `key`, `subject`, `body`,
and a `status` of draft or published. `key` is one of the ten above and is
unique. `body` is plain text with paragraphs. The app turns it into both
the plain and the HTML form of the email, as the invite email does.

Placeholders in double braces: `{{name}}`, `{{first_name}}`, `{{skill}}`,
`{{site_url}}`, `{{dashboard_url}}`, `{{reapply_date}}`, `{{feedback}}`
and `{{link}}`. An unknown placeholder is left as typed and logged, so a
typo shows up in the admin's preview and not as a blank.

Each template also has a built-in copy in the app, in
`src/lib/mail/defaults.ts`. It is used when the CMS cannot be reached, or
has no published template for that key. So a CMS outage never stops an
email. The built-in "Not Yet" text is today's approved letter, word for
word. The others are drafted for the owner to correct before release.

Editors may create and edit templates. They may not delete one, and they
cannot add a key the app does not know.

## Sending

One module, `src/lib/mail/`, used by every email including the invite.

- It sends through the same Azure service as the invite.
- The sender is `MAIL_SENDER_ADDRESS`, which falls back to today's
  `INVITE_SENDER_ADDRESS`.
- The allow list applies to every email. On staging only the test
  addresses can receive anything, so a test can never write to a real
  person.
- Every send is recorded in `mailLog`: which template, which creator,
  when, and which admin for the two that are sent by hand. The address is
  not stored. Only the server writes it. Admins read it.
- The three emails that send by themselves are sent once. The log is what
  stops a second one: the send and the log entry happen together, keyed by
  creator and template, so a retry or a double click finds the entry and
  stops.
- A failed send is logged with its reason and shown to the admin for the
  two sent by hand. For the three sent by themselves it is logged, and
  the action that caused it still succeeds: a mail failure never stops an
  application being saved or scored.

## Confirming an address

Firebase already holds a "confirmed" mark on every account. This uses it.

- **Same address as the invite.** When the server marks an invite used, it
  compares the account's address with the invited one. If they match, it
  sets the mark. No email is sent and the person sees no extra step.
- **Different address.** The mark is not set. The application form shows a
  line at the top: "Confirm your email address to submit", with a button
  that sends the link. The link opens the site, which sets the mark and
  returns them to the form.
- **People who applied before this existed** can still edit and save. The
  check applies to a first application only, as the invite check does.
- The rules refuse a first application from an account without the mark.
  The form also checks, so the person is told why and is not left with a
  raw error.

Order on production, as with the invite gate: the app first, the rule
after. An applicant must have the "confirm" button before the rule can
refuse them.

## The decision, in the admin screen

After Verify, Emerging, Not Yet or Reject, the admin sees the email that
would go: the subject, and the body with the placeholders filled in and
the review notes placed as the feedback. They can edit both. Two buttons:
Send, and Close without sending.

- Sending records who sent it. The panel then shows "Decision email sent"
  with the date.
- If the admin closes without sending, the panel shows "Decision email not
  sent" with a button to open it again. A decision never silently lacks
  its email.
- A second send to the same person for the same decision asks first.
- This replaces the "Not Yet" window that opens the admin's mail program.

The same box appears when an admin publishes or hides a profile apart
from a decision.

## The reminder

A small job runs once a day. It finds Not Yet applicants whose
"apply again from" date is today or earlier, who have not been reminded,
and sends each one the reminder.

It runs as a scheduled GitHub workflow that calls one route on the site
with a shared secret, the way the CMS publish hook is protected. The
route does the work, so the logic lives in the app with its tests. It
reports how many it found and how many it sent, and "found 0" is printed
as plainly as any other count.

## Order of work

Four pieces, each released by itself, staging first.

1. **The mail module, the templates in the CMS, and "received".** The
   foundation. The invite email moves onto it unchanged.
2. **The decision email in the admin screen**, and the visibility email.
3. **Confirming an address.**
4. **"Review started", and the daily reminder.**

## Testing

A refusal gets two tests: that it refuses, and that normal use works.

- Unit tests for filling placeholders, for the fallback to the built-in
  text, for "send once", and for who the reminder picks.
- The rules, on staging: an unconfirmed account is refused a first
  application and a confirmed one is not. An account that applied before
  can still save.
- A real browser on staging, with the two allowed test addresses: each of
  the five emails arrives, reads correctly, and is logged once. A decision
  closed without sending shows as not sent. The confirmation link works
  and returns to the form.
- The allow list: on staging, an email to an address not on the list is
  refused and logged, and nothing is sent.
- A CMS that cannot be reached: the email still goes, with the built-in
  text.
- Email arriving in an inbox is checked by a person. No script can read
  the inbox.

## Not included

- Emails to reviewers or admins, such as "a new application is waiting".
- News or announcements to all creators.
- Unsubscribe. These are messages about a person's own application, not
  marketing. If that changes, it needs one.
- Text messages or WhatsApp.
- Requiring a confirmed address to read contact details.

## Settled with the owner on 2026-10-05

- **Replies go to `genius@kelelecollective.org`.** Every email carries it
  as the reply-to address. The sender stays as it is.
- **Every email is signed "Genius Team".** That replaces "Tobi / Kelele
  Collective" on the Not Yet letter.

## Still to confirm

- **The wording of the nine new emails.** Drafts come with the first
  piece, for correction before anything is sent to a real person.
