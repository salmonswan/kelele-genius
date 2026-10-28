# Contact details for members only: what it was tested against

Written 2026-10-05. Covers
`docs/superpowers/specs/2026-10-05-private-contact-details-design.md`.

All five steps of the release are done on staging and on production. The
leak is closed on both.

## What was wrong

A visitor with no account could read every listed creator's email, phone,
WhatsApp number and links, two ways:

- The profile page wrote them into its HTML.
- The public directory loads each listed creator's whole document in the
  browser, and that document carried them.

## Tested

- **Unit tests.** 447 pass. New ones cover: no contact detail survives
  into the record a page is rendered from, none is written to the creator
  document, the form's contact boxes are filled from the private record
  and keep what a person typed while it loaded, each half of the move
  script, and that the three copies of the field list agree.
- **The rules, on staging.** `scripts/check-contact-rules.mjs --stage2`,
  26 checks. A visitor with no account is refused the details of a listed
  profile and of a pending one, and still reads the listed profile itself.
  A member reads the details of a listed profile, and is refused on a
  pending one and on a verified one that is not public. A member cannot
  change someone else's. The owner reads and saves their own, and cannot
  add a field, save a number where text belongs, or write under another
  name. A new applicant saves the creator record and the details in one
  batch. A reviewer reads an application in their category and is refused
  in another. An admin reads and corrects any. With the second half on, an
  owner cannot put an email or a link on the creator record, an ordinary
  edit still saves, and a new record cannot carry a phone number.
- **The older rule checks.** Reviewer, invite and application rules all
  still pass with the second half on.
- **On the wire, on the staging website, with no account.** The profile
  page's HTML holds no email, phone, website or handle of a test creator,
  and no mail link. The database refuses the private record with 403. The
  public creator record holds none of the details. After the strip, the
  public directory query returned 7 creators and none carried any of the
  ten fields.
- **A real browser, on the staging website.** A visitor is asked to sign
  in, gets no "Get in touch" button, and nothing in their page holds a
  detail. The sign-in link returns to the same profile. A signed-in member
  gets the button, pointed at the creator's address, and sees the phone
  number and website.
- **The form, on the staging website.** A new application saves its
  details to the private record and none to the creator record. This ran
  with the second half of the rules on, so the app is proven not to write
  them. An edit keeps the details it did not touch and puts none back.
- **Nothing else broke.** All seven walks pass on the staging website,
  189 checks: contact, uploads, early uploads, reviewer, review, people
  and permissions.
- **The move script, on staging.** Copy: 11 copied, then 0 on a second
  run. Strip: 11 stripped, then 0 on a second run.

Every walk deleted what it made.

## Not tested

- A browser on production. It was checked on the wire, with no sign-in. No
  walk can run there, and nobody has yet looked signed in as a member.
- Signing in from the prompt and landing back on the profile, as one
  journey in a browser. The link's address was checked. Clicking it and
  signing in was not.
- The edit form's lock while the details load. It was not timed or seen
  in a browser, and no test held the load back to prove a box cannot be
  typed into.
- A failed load of the details in the contact card and in the edit form.
  The code says so on screen. No test forced the failure.
- A creator not moved yet, read through the fallback, in a browser. The
  walks made their test creators in the old shape for the review panel,
  which exercises it for an admin only.
- `scripts/clean-bad-links.mjs` against real records after its change. It
  has unit tests. It was not run.
- The two seed scripts after their change. One was dry-run. Neither was
  applied.
- A phone, a keyboard-only pass, and accessibility tools.

## Limits to know

- Anyone can create an account. This stops visitors and automatic
  harvesting, and ties each viewer to an account. It does not stop a
  person who signs up to collect details.
- A creator who types a phone number into their bio still shows it.
- A video on a profile still leads to the creator's own channel.
- Search engines may hold copies of profile pages from before the change.

## Defects found on the way

- **The edit form could be typed into before the stored details arrived.**
  With the details now loading from their own record, the first step
  would have complained about a missing email address that was simply not
  loaded yet, and a value typed early would have been kept over the stored
  one. The form is locked, and says so, until they arrive.
- **An old test asserted the leak.** `creator-public.test.ts` expected the
  email and phone to survive into the public record. It now expects them
  gone.

## Production, 2026-10-05

All five steps ran in order, on the owner's word.

1. Rules, first half. The repository file was put back afterwards.
2. Copy: 2 creators copied, then 0 on a second run.
3. The app: the pipeline passed, and production runs `genius-web:ceaac00`.
4. Strip: before it ran, both private records were compared with the
   creator records and matched on all ten fields. Then 2 stripped, and 0
   on a second run.
5. Rules, second half.

Checked afterwards as a visitor with no account, printing no detail:

- The one public creator's record carries no contact field.
- The profile page sent to a visitor holds none of that creator's six
  stored details, and no mail link.
- The public record read with no sign-in holds none of them.
- The database refuses the private record with 403.
- The public directory query returns one creator, with no contact field.
- Health, home, login, apply and about answer 200.

Production held two creator records, not one. A real application had
arrived since 2026-10-02, verified and public, with an email, phone,
website, Instagram handle and extra links. Those were readable by any
visitor until step 4.
