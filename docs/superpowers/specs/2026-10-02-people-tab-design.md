# People tab and reviewers by category

Written 2026-10-02. Agreed with the owner in conversation the same day.

## Why

Nothing in the app can give or remove a power. On 2026-10-02 the owner's
admin power had to be set by hand in the database. Reviewers will be needed
before real applications arrive, and setting each one by hand does not scale.

Today "reviewer" is one switch, and a reviewer can open every application.
The owner wants reviewers tied to talent categories, so a Photographer
reviewer opens Photographer applications and nothing else.

## What success looks like

- An admin gives and removes powers from a screen, with no database console.
- A reviewer can open only applications in their categories. The database
  rules enforce this, so it holds against a hand-written request.
- Nobody can lock the site by removing the last admin.

## Decisions made with the owner

1. The list shows every account, with a search box and a filter.
2. Two powers: admin, and reviewer for one or more categories.
3. Anyone can be made a reviewer. There is no check on their profile.
4. An admin may give a reviewer any category.
5. A category limits what a reviewer can open. It is not just a label.
6. The application's main skill decides its category. Side skills do not.

## What is stored

`users/{uid}` gains one field:

- `reviewCategories`: a list of discipline names, for example
  `["Photographer", "Illustrator"]`. Empty or missing means not a reviewer.

The values come from `skillsList` in `src/lib/constants.ts`, which has 16
names today.

`isReviewer` is no longer stored. Keeping both would give two fields that
can disagree. `AppUser.isReviewer` stays in the type as a worked-out value:
true for an admin, or when the list is not empty. `AppUser` gains
`reviewCategories`.

A record that still carries `isReviewer: true` and no list is not a
reviewer. Production has no such record (checked 2026-10-02). Staging has
seeded ones, so `scripts/seed-test-users.mjs` and the staging browser
scripts change with this work.

`isAdmin` is unchanged.

An application's category is `primarySkill` on the creator document. The
app already writes it on every save, from the main skill.

## The rules

All in `firestore.rules`.

- `isReviewer()` becomes: an admin, or an account whose `reviewCategories`
  is not empty.
- New helper `reviewsCategory(skill)`: true for an admin, or when `skill` is
  in the caller's `reviewCategories`.
- `creators/{id}` read: the reviewer branch becomes
  `reviewsCategory(resource.data.primarySkill)`. The owner branch and the
  public branch are unchanged.
- `review/{doc}` read, `application/{doc}` read, and `scores/{uid}` read and
  write: where they say `isReviewer()` today, they check the parent
  creator's `primarySkill` with `reviewsCategory`. Admin-only parts stay
  admin only.
- `ownApplication(id)` stays as it is. Nobody reviews their own application.
- `keepsOwnPowers()` also compares `reviewCategories`, so nobody edits their
  own list. The user create rule refuses a new record that carries a
  non-empty list.

Consequences to accept:

- An application whose stored `primarySkill` is an old or dropped name (for
  example "AI Specialist" or "Scenography") matches no category. Only admins
  can open it until the applicant edits it.
- An applicant can change their own main skill, which moves the application
  to another category's reviewers. That is their application to edit.

## The reviewer's query

Firestore refuses a query that could return a document the caller may not
read. So a reviewer's list query must carry the category.

New query in `src/lib/firestore/creators.ts`:
`subscribeReviewCreators(categories, onNext, onError)`, which asks for
`where("primarySkill", "in", categories)`. New hook `useReviewCreators`.
Admins keep `subscribeAllCreators`.

Risk to prove first: the rule compares against a list read from the
caller's user record, not a fixed list. The public query already proves the
fixed case. The first task of the plan proves the looked-up case against
staging. If Firestore refuses it, the fallback is one query per category
with `==`, merged in the hook. The rule is the same either way.

With 16 categories the `in` limit of 30 is not reached. No new index is
needed.

## The server

Two routes, both behind `requireAdmin`. `requireAdmin`'s refusal message
says "Only admins can manage invites." today. It becomes a message that fits
both uses.

`GET /api/people` returns every account: `uid`, `name`, `email`, `role`,
`isAdmin`, `reviewCategories`. It reads with the Admin SDK. It loads all
accounts in one go, and the browser does the search and filter. That is fine
for a few thousand accounts. It is not paged.

`PUT /api/people/[uid]/powers` takes `{ isAdmin, reviewCategories }` and
sets both together. Inside one transaction it:

1. Refuses a category that is not in `skillsList`. Removes repeats.
2. Refuses when the target account does not exist.
3. Refuses when the caller is the target and `isAdmin` would become false.
   Message: "You cannot remove your own admin power. Ask another admin."
4. Refuses when the change would leave no admin at all. Message: "This is
   the last admin. Make someone else an admin first."
5. Refuses a target whose record still uses the old `role: "admin"` form.
   Message: "This account uses the old admin record. Run the permission
   migration first." The migration is a separate, earlier step.
6. Writes both fields, and nothing else.

A refusal writes nothing. Each change that goes through writes one log
line: caller uid, target uid, and the new values. No email address goes in
the log.

Check 4 reads the admin records inside the transaction, so two admins
removing each other at the same moment cannot both succeed.

The rules still let an admin write a user record straight from the browser.
The screen never does. The server route is the only path the app uses.

## The screen

A third tab on the admin screen, "People", for admins only. A reviewer who
is not an admin never sees the tab, and the routes refuse them.

New component `src/components/admin/people-panel.tsx`, in the same style as
`invites-panel.tsx`.

- One row per account: name, email, an Admin badge, and a badge per
  category.
- A search box over name and email.
- A filter: Everyone, Admins, Reviewers, No powers.
- An Edit button per row. It opens a form with an admin switch and a tick
  box for each of the 16 categories.
- When the admin switch is on, a line says an admin can open every
  category. The tick boxes stay usable, so the list is kept if the admin
  power is later removed.
- Save calls the route. A refusal shows its message next to the form. A
  success updates the row.
- While the list is loading the screen says so. If loading fails it shows
  the error and a retry button, never an empty list.
- On your own row, the admin switch is locked and says why. The server
  refuses the change as well, so the lock is a courtesy and not the guard.

## The review screen

In `src/app/(app)/admin/page.tsx`:

- An admin sees every application, as today.
- A reviewer who is not an admin sees only their categories, through
  `useReviewCreators`. Their own application is still left out.
- With nothing to show, the screen names the categories they hold.

## Order of release

1. On production, run the permission migration first
   (`scripts/migrate-admin-permissions.mjs`), so no admin record uses the
   old form. This is already owed from the cutover plan.
2. Staging: rules, then the app, then reseed the test users.
3. Production: rules, then the app. Production has no reviewers, so the
   order cannot lock anyone out. Admin paths do not change.

## Testing

Refusals get two tests each: that they refuse, and that normal use still
works.

- **Rules, against staging.** A new script in the style of
  `scripts/check-invite-rules.mjs`, which refuses any project but staging.
  A Photographer reviewer reads a Photographer application, its private
  answers and its review note, and writes their own score sheet. The same
  reviewer is refused all four on an Illustrator application. An account
  with an empty list is refused. An account cannot change its own list. A
  reviewer is still refused on their own application. The list query works
  with the category and fails without it.
- **Server route.** Unit tests for each refusal above, and for a normal
  change going through. A reviewer who is not an admin gets 403 on both
  routes.
- **Browser, on staging.** An admin promotes an account to Photographer
  reviewer. That account signs in and sees a Photographer application and
  not an Illustrator one. The admin then removes the power and the review
  screen is gone for that account. Search and each filter are exercised.
- The existing staging scripts `reviewer-check.mjs` and
  `permissions-check.mjs` are updated to the new field and must still pass.

## Not included

- Emailing a person when they are made a reviewer.
- A screen showing the history of changes. The server log holds them.
- The permission migration itself. It is a separate script and runs first.
- Dropping the old `role == "admin"` halves from the rules and the code.
- Email verification, decision emails and progress emails. Those are the
  next piece of work, with their own spec.

## Documents to update

`AGENTS.md`: the paragraph on powers (`isReviewer` becomes
`reviewCategories`, and reviewers no longer read every application), and
the line that says reviewer notes are admin only, which was already wrong.
