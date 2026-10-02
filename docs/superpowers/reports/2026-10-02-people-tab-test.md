# What the People tab was tested against

Written 2026-10-02. Covers the plan in
`docs/superpowers/plans/2026-10-02-people-tab.md`.

The work is built and committed on `develop`, and not pushed. The new rules
are deployed to the staging Firebase project. The app was tested as a local
build pointed at staging data. Nothing here has touched production, and the
staging website itself still runs the older code until `develop` is pushed.

## Tested

- **The rules, on staging.** `scripts/check-reviewer-rules.mjs`, 39 checks,
  all pass. A Photographer reviewer opens a Photographer application, its
  private answers and its review note, and writes their own score sheet.
  The same reviewer is refused all four on an Illustrator application, and
  refused an application with no main skill. Their list query works with
  their category and is refused with none, with another category, and with
  a wider list. An empty list opens nothing. The old reviewer switch alone
  opens nothing. Nobody can give themselves a list or widen their own. A
  reviewer cannot score their own application but still reads their own
  record, including when that record has no main skill. An admin opens and
  lists everything. A reviewer with two categories lists both in one
  query, is refused a third, and reads their own score sheet but not
  another reviewer's.
- **The rules that were not meant to change.** `check-invite-rules.mjs` and
  `check-application-rules.mjs` both still pass.
- **The decision.** 18 unit tests in `src/lib/people/decide.test.ts`: each
  refusal, and each ordinary change going through.
- **The transaction and the routes.** 7 tests in
  `src/lib/people/server.test.ts` against a stand-in database, and 7 in
  `src/app/api/people/routes.test.ts`. They prove the caller, the target
  and both admin lists are read inside the transaction, that a refusal
  writes nothing, and that someone who is not an admin gets 403 on both
  routes.
- **The user record.** 9 unit tests in `src/types/user.test.ts`.
- **The whole unit suite.** 404 tests pass, the 41 above among them. The type check passes. The
  production build passes.
- **A real browser, local build on staging data.** `people-check.mjs`, 25
  checks, all pass, run again after the review fixes. An admin searches, uses each of the four filters, gives
  an account the Photographer category, and sees the badge. The stored
  record holds the list and no admin power. The admin's own switch is
  locked, and the server refuses the change as well. The server refuses an
  unknown category and an account that does not exist. An admin removes
  another admin. The new reviewer signs in, sees the Photographer
  application and not the Illustrator one, has no People tab, and is
  refused both routes. When the power is removed they are sent away from
  the review screen. An application saved under an old skill name carries
  an "Admins only" mark for the admin and is hidden from the reviewer. A
  reviewer holding a dropped category can be opened and saved, and the
  dropped one is removed.
- **The older walks.** `reviewer-check.mjs` and `permissions-check.mjs` were
  moved to the new field and both still pass.
- **By eye.** The People tab and the open edit form were looked at in
  screenshots at 1400 and 390 wide.

Every script deleted the accounts and records it made, and said so.

## Not tested

- Production. Nothing was deployed or run there.
- The staging website itself. The app ran as a local build, started with
  `next start` and not the standalone server file the deploy uses.
- Two admins removing each other at the same moment, as a real race. The
  transaction rereads the caller, and a test proves a caller who has lost
  the power is refused, but no test raced two real requests against
  Firestore.
- The refusal of an old `role: admin` record through the browser. It has a
  unit test only. Staging holds no such record.
- More than a handful of accounts. The list loads every account at once.
- A reviewer with several categories in a real browser. The rules check
  covers it, the browser walk does not.
- A real phone, and any accessibility tool. A keyboard-only pass was not
  done either.
- The seed script after its change. It was syntax-checked, not run.

## Defects found

- **The filter buttons ran off the edge at 390 wide.** Seen in the phone
  screenshot. They wrap now, and the fix was rechecked by screenshot.
- **A rules check run straight after a deploy can fail.** The first run,
  seconds after the staging deploy, failed three checks on the user record.
  The same run a minute later passed all 31. A release takes a moment to
  spread. `AGENTS.md` now says to wait.
- **A removed admin could still change powers once.** Found by the final
  review. The route checked the caller before the transaction, so with
  three admins, two who removed each other at the same moment both
  succeeded. The transaction now rereads the caller and refuses with 403.
  A test failed first and passes now.
- **The repository already has 4 lint errors,** in files this work does not
  touch. The files changed here have none.

## Records only admins can open

On staging, 10 of 11 creator records carry an old skill name such as
"Photography" or "Graphic Design". Those match no category, so no reviewer
can open them, only an admin. They were seeded test records. Both seed
scripts now write current names, and the eight seeded records were rewritten
on staging. A few hand-made test records there still carry old names.

One staging record shows "Photography" on screen and has no mark. Its stored
`primarySkill` is a current name while its `mainSkill.discipline` is an old
one. The mark follows the stored name the rules use, so it is right about
who can open the record, but the two fields disagree. That is point 4 in
"Left for later".

Production has not been counted. That is a step in the release list at the
end of the plan, and it matters: if the live record carries an old name, no
reviewer will see it.

## Left for later

The final review listed ten smaller points. Three were fixed on the owner's
word: a reviewer holding a renamed or dropped category can be saved again,
an admin sees an "Admins only" mark on an application no reviewer can
open, and `scripts/seed-staging-creators.mjs` writes current skill names
(it was rerun on staging). The other seven, in rough order of how much a
person would notice:

1. Two admins editing the same person at once: the second save silently
   overwrites the first.
2. A reviewer briefly sees "No applications in your categories yet" while
   the list is still loading.
3. A malformed answer from the list route shows as "No accounts match".
4. The rules do not tie `primarySkill` to `mainSkill.discipline`. The app
   always writes them the same. A hand-written request need not.
5. Stale comments in `firestore.rules`, and the unused `isReviewer()`
   helper.
6. `userToFirestore` is called by nothing. The real writer is
   `src/lib/auth/create-account.ts`.
7. The rules check does not cover the private answers under a record with
    no main skill, or the public directory query run by a signed-in
    reviewer.
