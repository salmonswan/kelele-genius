# Emails to applicants: what they were tested against

Written 2026-10-05. Covers
`docs/superpowers/specs/2026-10-05-applicant-emails-design.md`.

All four pieces are built and on staging. None is on production.

## What was built

1. A shared mail module, ten emails with built-in wording, a log of every
   send, and "we have received your application".
2. The decision email: the admin reads it, edits it and presses Send. The
   same window opens when a profile is published or hidden apart from a
   decision.
3. Confirming an address: at once when an invite is used by an account
   with the address it was sent to, by a link otherwise. A first
   application is refused without it.
4. "A reviewer has started", and a daily route that reminds Not Yet
   applicants on the day they may apply again.

## Tested

- **Unit tests.** 531 pass. For the emails they cover: filling
  placeholders, a misspelt one left visible, a name that tries to inject
  markup made harmless, a subject that tries to add a header flattened,
  the fallback to built-in wording, sending once, retrying after a
  failure, not announcing an application decided long ago, the feedback
  text of the approved Not Yet letter, what stops an email going out, who
  may announce a review, who the reminder picks, and that two addresses
  are the same one.
- **Real emails, on the staging website.** `mail-check.mjs`, 22 checks.
  Three emails were sent to an address on the staging allow list and the
  owner confirmed all three arrived and read correctly: "application
  received", "a reviewer has started", and a decision. Each is recorded
  once in the log, with no address in the record. A second request for the
  first two sends nothing. The emails went to the address on the account,
  with a different address in the contact details to prove which is used.
- **Who may do what, on the staging website.** Someone who is not an admin
  cannot read or send a decision email. Nobody can announce a review
  before saving a score sheet, and an applicant cannot announce their own.
  The reminder route refuses a caller with no secret and with a wrong one.
- **The decision window, in a browser on staging.** `review-check.mjs`, 46
  checks. Verifying opens the email. Nothing is sent by deciding, and
  closing sends nothing. The panel then says the email was not sent. The
  Not Yet letter picks up the "what's missing" lines. A placeholder left
  in the text is named and Send goes off. A send to an address off the
  allow list is refused, says nothing was sent, and is recorded as failed
  with who tried.
- **Confirming an address, in a browser on staging.** `confirm-check.mjs`,
  13 checks. An invite sent to one address is used by an account with
  another: the code works, the address is not confirmed, the form asks for
  it and can still be filled in. Saying "I have confirmed it" without
  doing so is not believed. A real link, made the way the server makes it,
  confirms the address on this site's own page, does not work twice, and
  the form's line then goes away.
- **The invite case.** In both form walks, an invite sent to the address
  the account signed up with confirms it on the spot.
- **The rule, on staging.** With the confirmed-address rule on, an account
  with an invite but an unconfirmed address is refused a first
  application, and a confirmed one is not. All four rule checks pass.
- **The allow list.** A test applicant whose address is off the staging
  list is sent nothing, three different ways: the received email, the
  decision email and the confirmation link. Each says so, and the Submit
  or the decision still succeeds.
- **The CMS fallback, for real.** The staging CMS has no email templates
  yet and answers 403. The app logged that and used the built-in wording
  for every email in these runs.
- **Keyboard.** Focus moves into the decision window and the profile
  window, Tab and Shift+Tab stay inside, Escape closes them, and focus
  returns to the button that opened the profile window.

Every walk deleted what it made.

## Not tested

- Production. None of this is there.
- The wording in the CMS. `scripts/cms-schema.mjs` has not been run
  against either CMS, so no email has yet been sent with CMS wording, and
  no editor has changed one.
- A confirmation email arriving in an inbox, and its link clicked from
  there. The link was made and followed by the walk. The email itself was
  only ever addressed to a test address off the allow list.
- Submit being refused in the browser for an unconfirmed address. The
  rule refuses it, which is tested. The form's own message is not.
- The daily reminder actually running. The route is closed until
  `CRON_SECRET` exists. Its logic has unit tests only, and no scheduled
  job exists yet.
- The email for a profile published or hidden apart from a decision. It
  shares the decision window's code, and was not walked by itself.
- "Review started" when the reviewer leaves the page in the same instant
  they save. The request is cut off, and the next save sends it.
- How the emails look in different mail programs. One inbox was checked.
- A phone, and accessibility tools beyond the keyboard checks above.

## Defects found on the way

- **The confirmation link could not be made on staging.** Firebase's link
  returns to a site only when that site's address is on a list in the
  Firebase console, and staging's was not. The link now lands on this
  site's own `/confirm` page and needs no list.
- **The spec sent decisions to the wrong address.** It named the contact
  email, which nobody confirms. They go to the account's address now.
- **Three checks in the walks went out of date** when "review started"
  began writing to the mail log. They were counting every entry, not only
  decision emails. The walks were wrong, not the app.
- **One staging build failed fetching fonts from Google.** The next build
  passed unchanged. The build depends on Google answering.

## Still needed before production

Each needs the owner.

1. The ten drafts in `src/lib/mail/defaults.json`, read and corrected.
2. `scripts/cms-schema.mjs` run on each CMS, with the CMS admin sign-in.
3. `CRON_SECRET`: a new secret in the password store, in each vault and on
   each container app, and a scheduled job that calls the route.
4. The release order: the app first, then the confirmed-address rule. The
   rules file in the repository has the rule on, so the first production
   rules deploy must comment that one line out, as was done for the invite
   gate.
