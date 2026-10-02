# What the People tab was tested against

Written 2026-10-02. Covers the plan in
`docs/superpowers/plans/2026-10-02-people-tab.md`.

The work is built and committed on `develop`, and not pushed. The new rules
are deployed to the staging Firebase project. The app was tested as a local
build pointed at staging data. Nothing here has touched production, and the
staging website itself still runs the older code until `develop` is pushed.

## Tested

- **The rules, on staging.** `scripts/check-reviewer-rules.mjs`, 31 checks,
  all pass. A Photographer reviewer opens a Photographer application, its
  private answers and its review note, and writes their own score sheet.
  The same reviewer is refused all four on an Illustrator application, and
  refused an application with no main skill. Their list query works with
  their category and is refused with none, with another category, and with
  a wider list. An empty list opens nothing. The old reviewer switch alone
  opens nothing. Nobody can give themselves a list or widen their own. A
  reviewer cannot score their own application but still reads their own
  record, including when that record has no main skill. An admin opens and
  lists everything.
- **The rules that were not meant to change.** `check-invite-rules.mjs` and
  `check-application-rules.mjs` both still pass.
- **The decision.** 13 unit tests in `src/lib/people/decide.test.ts`: each
  refusal, and each ordinary change going through.
- **The user record.** 9 unit tests in `src/types/user.test.ts`.
- **The whole unit suite.** 385 tests pass, the 22 above among them. The type check passes. The
  production build passes.
- **A real browser, local build on staging data.** `people-check.mjs`, 20
  checks, all pass. An admin searches, uses each of the four filters, gives
  an account the Photographer category, and sees the badge. The stored
  record holds the list and no admin power. The admin's own switch is
  locked, and the server refuses the change as well. The server refuses an
  unknown category and an account that does not exist. An admin removes
  another admin. The new reviewer signs in, sees the Photographer
  application and not the Illustrator one, has no People tab, and is
  refused both routes. When the power is removed they are sent away from
  the review screen.
- **The older walks.** `reviewer-check.mjs` and `permissions-check.mjs` were
  moved to the new field and both still pass.
- **By eye.** The People tab and the open edit form were looked at in
  screenshots at 1400 and 390 wide.

Every script deleted the accounts and records it made, and said so.

## Not tested

- Production. Nothing was deployed or run there.
- The staging website itself. The app ran as a local build, started with
  `next start` and not the standalone server file the deploy uses.
- Two admins removing each other at the same moment. The transaction is
  written to refuse one of them, and the decision for that case has a unit
  test, but no test raced two real requests.
- The refusal of an old `role: admin` record through the browser. It has a
  unit test only. Staging holds no such record.
- More than a handful of accounts. The list loads every account at once.
- A reviewer with several categories in a real browser. The rules check
  covers one category and a refused wider list.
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
- **The repository already has 4 lint errors,** in files this work does not
  touch. The files changed here have none.

## Records only admins can open

On staging, 10 of 11 creator records carry an old skill name such as
"Photography" or "Graphic Design". Those match no category, so no reviewer
can open them, only an admin. They are seeded test records. The seed script
now writes a current name for new ones.

Production has not been counted. That is a step in the release list at the
end of the plan, and it matters: if the live record carries an old name, no
reviewer will see it.
