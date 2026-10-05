# What the People tab was tested against

Written 2026-10-02. Covers the plan in
`docs/superpowers/plans/2026-10-02-people-tab.md`.

The work is on `develop` and pushed. Staging runs it, as image
`genius-web:6197663`, with the new rules. It was tested first as a local
build pointed at staging data, then on the staging website itself. Nothing
here has touched production.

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
- **The staging website itself.** After the push, the same three walks
  ran against `https://genius-staging.fikia.app`: 25, 28 and 14 checks, all
  pass.
- **By eye.** The People tab and the open edit form were looked at in
  screenshots at 1400 and 390 wide.

Every script deleted the accounts and records it made, and said so.

## Not tested

- Production. Nothing was deployed or run there.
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

## Release to production, 2026-10-02

In this order, each on the owner's word:

1. The permission migration ran on production. One record changed:
   the first admin's role went from `admin` to `finder` with `isAdmin` set.
   A second run found nothing left. No account uses the old form now.
2. The live creator records were read. There is one, verified, stored
   under the old name "Graphic Design". It carries the "Admins only" mark
   and no reviewer could open it. It needs no review, so nothing was
   changed.
3. The rules were deployed and read back. They carry the category checks
   and the invite gate.
4. `main` was fast-forwarded to `develop`, 119 commits. Production had
   been running `develop`'s code since the move to Azure, deployed by
   hand, so the only new code was this feature.

Tested on production, under the real name: the pages answer 200, the
health check names the production project and CMS, both People routes
answer 401 with no sign-in and with a made-up token, and the invite guard
still holds. The owner opened the People tab as an admin and reported it
working.

Not tested on production: a reviewer signing in and seeing only their
category, since there are no reviewers there yet, and the first admin
signing in with the migrated record.

Defects found during the release:

- **The production pipeline had never run on Azure, and its first run
  failed.** It looked the CMS address up in Azure, which the deploy
  identity may not read. Nothing was deployed and the site stayed up. The
  app went out with `deploy/azure/deploy-web.sh prod` instead. The address
  is now written into the pipeline, as staging's is, and the next run
  passed every step. Production runs `genius-web:25d9465`.
- **Production holds two test accounts** from before this work,
  `test-creative@kelele.test` and `test-finder@kelele.test`. The one
  public creator profile may belong to the first. Not confirmed, and not
  touched.

## Left for later

The final review listed ten smaller points. Three were fixed on
2026-10-02 and the other seven on 2026-10-05. None is open.

Fixed on 2026-10-05, with a test for each where a test can reach it:

1. Two admins editing the same person. The form sends what it showed when
   it opened, and the server refuses the save, with a message, when the
   account has changed since. Unit tests cover both directions.
2. A reviewer no longer sees "No applications in your categories yet"
   while the list is still loading. The list hook reports loading until
   the first list or the first error arrives.
3. A malformed answer from the list route is shown as a failure with a
   retry, not as "No accounts match".
4. The rules tie `primarySkill` to `mainSkill.discipline` on an owner's
   create and on an edit that touches either. Checked on staging, both
   directions.
5. The unused `isReviewer()` helper is gone from the rules, and the three
   stale comments are corrected.
6. `userToFirestore`, which nothing called, is deleted with its test.
7. The rules check now covers the private answers, the note and a score
   sheet under a record with no main skill, and the public directory
   query run by a signed-in reviewer. It holds 46 checks.

Not tested for these seven: points 1 to 3 in a browser. They have unit
tests, and the walks that exercise the same screens still pass.
