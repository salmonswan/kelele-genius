# Contact details for members only

Written 2026-10-05. Agreed with the owner in conversation the same day.

## Why

The owner saw that a visitor with no account can read every creator's
contact details. It is worse than what the screen shows:

1. The profile page writes the email, phone and WhatsApp number into the
   page for anyone, search engines included.
2. The directory loads each public creator's whole record in the browser.
   That record holds the contact details, so anyone can read them for
   every listed creator at once, whatever the screen shows.

Firestore allows or refuses a whole document. It cannot return a document
with some fields removed. So hiding the details on screen would not fix
the second leak. The details have to leave the public document, the same
way reviewer notes and the private answers did.

## Decisions made with the owner

- Only registered members see contact details. A member is anyone signed
  in to an account. Guest mode is not signed in.
- Contact details are all ten of: email, phone, WhatsApp, website,
  Behance, Instagram, YouTube, LinkedIn, the "other portfolio" link, and
  the extra links list.
- What stays public: the profile, the pictures and the videos.

## Where the details live

`creators/{id}/contact/current`, with exactly those ten fields and
`updatedAt`. The type is `CreatorContact` in `src/types/creator-contact.ts`.

`creatorToFirestore` stops writing the ten fields, so the creator document
never gains them again. `creatorFromFirestore` still reads them when a
document has not been moved yet, so nothing goes blank during the move.
`toPublicCreator` blanks them, so the server never puts them in a page.

## Who can read the private record

- Admins, and a reviewer of that application's category.
- The owner of the profile.
- Any signed-in account, when the profile is public and verified.

Nobody else. Only the owner and admins write it. The owner writes it in
the same batch as the creator document, so the rule checks ownership with
`getAfter`, as the private answers rule does.

## What people see

- No account, or guest mode: the profile and the work. In place of the
  contact card, "Sign in to see contact details" and a button that returns
  them to the same profile after signing in.
- Signed in: the contact card as today.
- While the details load: the card says so. If they fail to load: the card
  says so. Neither looks like "this creator gave no contact details".

The reviewer panel, the owner's edit form and all three previews keep
showing the details, each from the private record. The edit form loads
them under the same lock as the private answers: it cannot be saved until
they have arrived, or a save would wipe them.

## Moving what is already stored

`scripts/migrate-creator-contact.mjs`, in two halves. It reports unless
given `--apply`.

- `--copy` writes the private record for each creator whose document still
  carries any of the ten fields. It never overwrites a private record that
  already exists.
- `--strip` deletes the ten fields from a creator document, and only where
  the private record exists and holds the same values.

## Order of release, on staging and then production

1. Rules, first half: allow the private record.
2. Script `--copy`. The old app keeps working, since nothing is removed.
3. The app.
4. Script `--strip`. From here the leak is closed.
5. Rules, second half: refuse the ten fields on the creator document for
   anyone but an admin, so they cannot come back.

Steps 1 and 5 are one rules file. The second-half lines are commented out
for step 1, the way the invite gate was.

## Testing

A refusal gets two tests: that it refuses, and that normal use works.

- **Rules, against staging**, in `scripts/check-contact-rules.mjs`: a
  signed-in member reads the details of a public, verified profile. No
  account is refused. A member is refused on a pending profile. The owner
  reads and writes their own. A reviewer of the category and an admin read
  them. A stranger cannot write them. After step 5, an owner's save that
  carries a contact field on the creator document is refused, and an
  ordinary save is not.
- **The page itself.** With no sign-in, the profile page's HTML and the
  public directory query hold no email, phone, WhatsApp number or link
  for a seeded creator. Checked on the wire, not on the screen.
- **A real browser.** No account: the prompt, and no details. Signed in:
  the details. The owner edits and saves, and the details survive. A new
  application saves its details to the private record and none to the
  creator document.
- **The script.** Run on staging. Copy, then strip, then a second run of
  each finds nothing to do.

## Not included

- Limits on how many profiles one account may open. A person who signs up
  to collect details is not stopped by this.
- Filtering contact details typed into the bio or other free text.
- Requiring a confirmed email address before seeing details. That belongs
  with the email work.

## Also touched

- `scripts/clean-bad-links.mjs` mends links on the creator document. It
  has to read and write the private record, or it would find nothing.
- `AGENTS.md`.
