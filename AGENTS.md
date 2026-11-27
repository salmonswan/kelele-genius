<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Environments

Two environments, both on Azure. Staging left the shared Contabo host on
2026-09-25 and production on 2026-10-02. `develop` deploys staging
(`genius-staging.fikia.app`), `main` deploys production
(`genius.kelelecollective.org`). See README.md for the full table.

Work goes to `develop` first. Do not push directly to `main` without the change
having run on staging.

An image belongs to one environment. The browser code's Firebase project
and CMS address are fixed at build time, so a staging build and a production
build of the same commit are different images. Their tags say so:
`genius-web:staging-<sha>` and `genius-web:prod-<sha>`, in both pipelines
and in `deploy/azure/deploy-web.sh`. Never go back to a tag made of the
commit alone. Both environments build every commit, so that tag was written
twice and the later build owned it, and staging, which sleeps and pulls its
image again on waking, ran production's browser code for most of three days
in October 2026. Nothing errored. The pipelines' "wired to" checks are what
caught it, so do not remove those either.

Local development points at the `kelele-genius-staging` Firebase project.
Never repoint it at `kelele-genius`.

The host runs more than thirty unrelated sites behind one nginx and one Docker
daemon. Reload nginx, never restart it. Never prune Docker volumes or networks
there.

# Content (CMS)

The CMS is Directus, on its own address. Sanity was removed from this
repository on 2026-09-26: the embedded studio at `/studio`, the draft-mode
route, `src/sanity/`, both root config files and the three npm packages are
all gone, and there are no `NEXT_PUBLIC_SANITY_*` build values any more. The
Sanity project itself still exists at sanity.io and still holds the original
content, so nothing was lost, but no code reads it. Do not add it back to
solve a content problem.

Editors reach Directus at its own address, not through this app, so no route
here needs excluding from the matcher in `src/proxy.ts`.

`/api/revalidate` is authenticated by the shared secret in
`CMS_REVALIDATE_SECRET`. Directus does not sign the body, so there is no
signature to verify. The staging nginx vhost used to exempt this path from
basic auth; staging runs on Azure now, with no nginx and no password wall.

The content routes (`/about`, `/blog`, `/blog/[slug]`) render per request on
purpose. Do not add caching back to `src/cms/fetch.ts` or make those routes
static without re-verifying end to end that a publish still reaches the live
page. Tag invalidation itself is fine (`revalidateTag` and `revalidatePath`
were confirmed working against the real standalone server): the frozen page
came from reading Sanity's CDN, which is eventually consistent, so a re-render
triggered by the publish webhook could refetch the still-stale value and cache
it for a full hour. Directus has no such CDN in front of it, but the lesson is
the same: prove a publish arrives before trusting a cache. See README's "How
publishing reaches the live site" for the full account.

A CMS fetch failure during `next build` is handled by `isProductionBuildPhase`
in `src/cms/fetch.ts`, which throws instead of swallowing it so the failure
fails the build rather than baking an error page into static HTML. This guard
is currently dormant insurance: all three content routes are dynamic, so none
of them renders at build time and the build-phase branch never runs today. Do
not delete it; it protects the moment any of these routes goes back to being
prerendered.

The legal pages (`/terms`, `/privacy`) read versioned rows from the Directus
`legal_documents` collection. A published version is never edited, only
replaced by a new version. The rows are the record of what wording was live
when, and an edit in place would silently make that record false. The Content
editor's update permission in `scripts/cms-schema.mjs` is limited to rows whose
stored status is `draft`, and editors have no delete on this collection. Do not
widen either. `change_note` is left out of the public field list on purpose.
Do not publish test versions on production: editors cannot remove them, and
each one becomes part of the legal record. A missing version shows the
unavailable message with a 200, never a 404.

# Creator data

Creator reads are restricted to four readers: admins, a reviewer whose categories include the record's `primarySkill`, the record's owner matched on `userId`, and records that are both `isPublic` and of status `verified` or `verifiedEmerging`. A client query against `creators` must carry `where` clauses matching one of those branches because Firestore rejects a query that could return a document the caller cannot read rather than filtering it. Adding an unconstrained `onSnapshot` back will break the directory outright, not degrade it.

The four query shapes live in `src/lib/firestore/creators.ts` as `subscribeCreators` (public), `subscribeMyCreators` (owner), `subscribeReviewCreators` (a reviewer's categories) and `subscribeAllCreators` (admin), with hooks `useCreators`, `useMyCreator`, `useReviewCreators` and `useAllCreators`. Each one matches a branch of the rule. Changing one without the other breaks it.

A reviewer's list query must name their categories: `subscribeReviewCreators` asks for `primarySkill in <their list>`, and the rule refuses anything wider. The rule reads `resource.data.primarySkill` directly and not through `get()`, because that is what lets Firestore match it to the query. An application whose `primarySkill` is missing, old or dropped matches no category, so only admins can open it. `scripts/check-reviewer-rules.mjs` checks all of this against staging and refuses any other project. Run it a minute after a rules deploy, not straight away: a release takes a moment to spread, and a run in that gap fails checks that pass on the next run.

Reviewer notes live at `creators/{id}/review/current`. Only an admin writes them. Admins, a reviewer of that category, and the applicant they are about can read them. They are deliberately not on the creator document because every read path that returns a creator would serialize them, which is how they reached public profile HTML before. `creatorToFirestore` no longer writes them and `scripts/seed-test-users.mjs` no longer stamps them. Do not put them back on the creator document.

`/profile/{id}` is gated on verified-and-public through `fetchPublicCreatorServer` and returns a real 404 otherwise, so the URL does not confirm that someone applied. Note the Admin SDK bypasses Firestore rules entirely, so this gate is the only thing protecting that page; no rule change substitutes for it.

A profile that is not public yet is shown through `ProfilePreviewButton`
(`src/components/profile/profile-preview.tsx`), never through
`/profile/{id}`. It opens the same `ProfileContent` layout in a window over
the page, from a record the viewer was already allowed to load: a reviewer
on the review panel, an applicant on their dashboard, and an applicant on
the last step of the form, before anything is saved. Do not link a
reviewer or a pending applicant to `/profile/{id}`; they get "not found",
which is what that page is for. On the review panel it opens with
`side`: on a screen 1024px or wider the profile docks on the right
(`ProfileSidePanel`), and the page and footer, marked `data-side-room` in
`AppShell`, make room for it, so the reviewer scores beside it. It holds no
focus and covers nothing. A narrower screen gets the window. The form's preview and Submit both build
the record with `buildCreatorDraft` in `src/lib/apply/build-draft.ts`, so
a preview cannot drift from what gets saved. Keep it that way.

`AuthGate` must keep skipping `/profile`. When it wrapped that route, the response started streaming before `notFound()` ran, and once streaming starts the HTTP status is already sent, so every non-public profile returned 200 with 404 content. The gate looked correct in a browser and was wrong on the wire.

The composite index on `creators` over `isPublic` then `status` is required by the public query. Rules and indexes are deployed explicitly with `npx firebase-tools deploy --only firestore:rules,firestore:indexes --project <staging|prod>`, never by the GitHub Actions pipeline.

One account holds one application. `/apply` looks up the account's own
record first (`ApplyWizard` in `src/components/apply/wizard.tsx`) and, if
there is one, opens it to edit exactly as Edit profile does. The blank form
waits for that answer, and a failed lookup shows a retry screen rather than
a blank form. Before this, an applicant who came back through the sign-in
screen or their invite link got a blank form, and production gained a
second application from one person on 2026-10-27. The rules do not enforce
one per account; this check in the form is the only guard.

Submitting an application switches the account from "finder" to "creative", through `/api/apply/creative-role`, since `firestore.rules` stops a user changing their own role and the switch has to happen server-side. Sign-in re-runs the same check, so a switch that failed at submit time heals itself the next time the person signs in. This route must never grant or remove "admin".

What an account IS and what it MAY DO are separate fields. `role` is
"finder" or "creative". `reviewCategories` is a list of talent categories:
a reviewer may open and score only applications whose `primarySkill` is in
it. `isReviewer` is no longer stored. It is worked out: an admin, or a list
that is not empty. `isAdmin` may also verify, turn down, publish, manage
invites and change powers, and every admin counts as a reviewer of every
category. Only an admin writes either field: the rules refuse an update
that changes one unless an admin makes it, so nobody promotes themselves.
Powers are changed only through `PUT /api/people/{uid}/powers`, from the
People tab on the admin screen. It refuses removing your own admin power,
removing the last admin, and editing a record that still uses the old
`role: admin` form. The decision is the pure function in
`src/lib/people/decide.ts`; the transaction around it reads every admin
record, so two admins removing each other at once cannot both succeed. Which dashboard someone sees follows whether they hold
a creator record, never their powers, because a reviewer with a profile is
the normal case. The old `role == "admin"` is still accepted in
`firestore.rules`, `userFromFirestore` and `requireAdmin` so a deploy cannot
lock admins out before `scripts/migrate-admin-permissions.mjs` runs; on
production, rules first, then the app, then the script. Drop those halves
only once every admin record carries `isAdmin`.

A reviewer scores, an admin decides. A peer reviewer reads the
applications in their categories, writes one score sheet of their own at
`creators/{id}/scores/{uid}`, and sets `ready` on it to hand it over. They
cannot verify, turn down, publish or manage invites, and they cannot read
another reviewer's sheet, so two reviewers never see each other's marks
before they finish. The admin reads every sheet on an application, in
full, and decides from them. The admin does not have to score: their own
sheet is optional and folded away on the review panel. Verify and Emerging
need at least one sheet marked ready, and no ready sheet with an unmet
minimum or a red flag (`decisionGate` in `src/lib/review/decision.ts`). A
sheet that is not marked ready counts for nothing either way. Not Yet and
Reject are never gated. Deciding saves the admin's own sheet only if they
have one, so a decision never adds an empty review under the admin's name.
This gate lives in the screen: the rules let an admin change a status
regardless, so it guards against a mistake, not against an admin.

Nobody reviews their own application. `ownApplication()` in
`firestore.rules` refuses a score, a review note, a status change and a
publish on the record whose `userId` is the caller's, admins included, and
the review screen leaves a peer reviewer's own record out of the list
altogether. An admin's own profile is still theirs to edit, through the
owner branch, which has never been allowed to change status or visibility.
If an admin's own record ever has to be verified, another admin does it;
there is no self-serve path and that is deliberate.

Creators join by invite. A non-admin creator create requires
`applyGrants/{uid}`, which only the server writes, inside the transaction in
`src/lib/invites/server.ts` that marks the invite used. `invites` and
`applyGrants` have no client write at all. Invite documents are keyed by the
SHA-256 of the code, and the code itself is never stored or logged. The
invite gate must reach production AFTER the app, or an uninvited person
applying meets a raw Firestore error because the code screen does not exist
yet. The private answers rule below must reach production BEFORE the app.
Both live in this one rules file, so the cutover deploys the rules twice
with the app in between: see
docs/superpowers/plans/2026-09-20-production-cutover.md, which is the only
correct order and is not obvious from either paragraph alone. `scripts/check-invite-rules.mjs` checks the rules against
staging and refuses any other project.

The two routes that try a code, `/api/invites/check` and
`/api/invites/redeem`, share one allowance of five tries in any 60 seconds
per address. The app counts it, in `inviteAttempts`, one document per
address inside a transaction (`src/lib/invites/attempts.ts`). Front Door has
a limit of its own, but each of its servers counts alone, so at five a
minute it leaks: eight requests passed it on 2026-09-30. Do not remove the
app's count on the grounds that Front Door has one.

`INVITE_SOURCE` says where the caller's address may be read from:
`front-door` on production, `ingress` on staging. There is no value that
means open, and a deployed server without it answers 503 on both routes.
The pipelines only swap the image, so the setting has to be on the
container app before code that needs it arrives. On production the proof
that a request came through Front Door is the `X-Origin-Secret` header,
never `X-Azure-FDID`: that id is public, and anyone calling the container
app's own address can send it.

Contact details are for members only and live at
`creators/{id}/contact/current`: email, phone, WhatsApp, website, Behance,
Instagram, YouTube, LinkedIn, the "other portfolio" link and the extra
links list (`CreatorContact` in `src/types/creator-contact.ts`). They are
deliberately NOT on the creator document. Firestore hands out a whole
document or none of it, and the public directory reads every listed
creator's document without signing in, so a field on that document is
public whatever the screen shows. Hiding it in the page is not a fix. Do
not put any of the ten back: `creatorToFirestore` leaves them out,
`toPublicCreator` blanks them so the server never renders them, and the
second half of the rules refuses them on the creator document. Readers of
the private record are admins, a reviewer of that category, the owner, and
any signed-in account once the profile is public and verified. A visitor
with no account is refused, and `LinkUpCard` shows them a sign-in prompt
because it never receives the details, not because it hides them. The
owner writes the record in the same batch as the creator document, so its
rule checks ownership with `getAfter`. The edit form loads it under the
same lock as the private answers and stays locked until both arrive: a
save writes each record whole, so a save without one would wipe it.
`fetchCreatorContact` falls back to the creator document for a record not
moved yet; `scripts/migrate-creator-contact.mjs` moves them, `--copy`
before the app and `--strip` after. `scripts/check-contact-rules.mjs`
checks the rules against staging, with `--stage2` once the second half is
live. A new field that says how to reach or find a creator belongs in the
private record, in `CONTACT_FIELDS`, and in the three copies of that list
the tests hold together (the type, the migration script, the link
clean-up).

Answers only reviewers see live at `creators/{id}/application/current`:
references, comments, certificates, how the applicant heard about the
platform, which gallery pictures were made with AI, and when the terms were
accepted (`termsAcceptedAt`, stamped by the server). Owner and admins read
it. It is written in the same batch as the creator document, so the rule
checks ownership with `getAfter`. Do not move these fields onto the creator
document, for the same reason as reviewer notes. `scripts/check-application-rules.mjs`
checks this rule against staging. On production this rule must land BEFORE
the app, because the app writes this document on every submit and without
the rule every application fails to save. That is the opposite order to the
invite gate above, which is why the cutover plan splits the rules deploy in
two.

# Emails to applicants

Everything the app emails goes through `src/lib/mail/`. Read
`docs/superpowers/specs/2026-10-05-applicant-emails-design.md` first.

The app writes to the address on the applicant's ACCOUNT
(`applicantAddress`), never to the email in their contact details. The
contact email is whatever a creator types for clients, and nobody confirms
it. The account's address is the one that gets confirmed before a first
application, so it is the one a decision can safely go to.

Wording lives in the CMS, in `email_templates`, one row per key. The app
falls back to `src/lib/mail/defaults.json` whenever the CMS cannot be
reached or holds no published row for a key (`loadTemplate`), and logs
which it used. Do not remove the fallback to "trust the CMS": without it a
CMS outage silently stops decisions reaching people. `defaults.json` is
also what `scripts/cms-schema.mjs` gives the CMS as its first rows, so the
two cannot drift. A new email needs its key in `TEMPLATE_KEYS`, a built-in
copy, and a label in the CMS script; tests hold the three together.

Three emails send by themselves, once per application: `received` (the
form reports a first Submit through `/api/apply/creative-role`),
`review_started` (the review screen reports a saved score sheet, and the
server checks the sheet exists before writing to anyone) and
`reapply_reminder` (the daily route). "Once" is `sendOnce`: it claims a
`mailLog` entry in a transaction before sending. Never send one of these
outside it. A failure to send never fails the thing that caused it.

A decision is never emailed by itself. After Verify, Emerging, Not Yet or
Reject the admin sees the text in `DecisionEmailBox`, edits it and presses
Send. Closing sends nothing, and the review panel then says the decision
email was not sent. `checkOutgoing` refuses a send while a placeholder or
the feedback marker is still in the text. Do not add an automatic send to a
decision: a wrong click would send a rejection that cannot be taken back.

`mailLog` records every send, with who sent it for the ones sent by hand.
It holds no address, on purpose. Only the server writes it.

The allow list (`INVITE_EMAIL_ALLOWLIST`) applies to every email. Staging
holds two test addresses, so a test can never write to a real person. A
walk that needs a real email uses one of those two.

A first application needs a confirmed address:
`request.auth.token.email_verified` in the creator create rule. Redeeming
an invite confirms it at once when the account's address is the one the
invite was sent to (`confirmIfInvited`). Otherwise the form shows a line
with a button, and the link lands on this site's own `/confirm` page. Do
NOT pass Firebase a return address when making the link, and do not link to
Firebase's own page: Firebase refuses a return address that is not on a
list in its console, staging's was not, and the link could not be made at
all. Only the one-time code is taken from Firebase's link
(`ownConfirmLink`). The rule must reach an environment AFTER the app that
offers the link, the same order as the invite gate. Firebase makes one link
a minute per address.

The daily reminder route, `/api/cron/reapply-reminders`, needs
`CRON_SECRET`. There is no value that means open: without it the route
answers 503.

# Signing in

The server session cookie is `__kelele_session`, named once in
`src/lib/auth/session-cookie.ts`. Three places read it and all three used to
treat "the cookie exists" as "this person is signed in": `src/proxy.ts`, the
login page and the signup page. That belief is wrong whenever the cookie
outlives the browser's Firebase sign-in, which happens when a token expires,
another tab signs out, site data is cleared, or the logout request is
dropped. The two halves then bounced a signed-out person between the app and
the login screen for ever, which is the endless spinner people reported.

Only the browser knows Firebase is signed out, so `AuthGate` says so by
sending them to `/login?signedout=1` with a whole page load. The proxy
answers that marker by dropping the cookie and letting the login screen
render, and `shouldSkipAuthScreen` makes both auth pages stand aside for the
same marker. Answering rather than redirecting is what makes the loop
impossible, even if the browser ignores the deletion, so do not turn that
branch back into a redirect. A cookie WITHOUT the marker still means signed
in and is still sent on to `next`, which is what carries an invite code
through; `src/proxy.test.ts` holds both halves, and
`.superpowers/sdd/2026-09-18-creator-invites/stale-cookie-check.mjs` drives a
real browser that holds a forged stale cookie.

Since 2026-11-27 the homepage `/` is public, like `/profile`. `HomeGate`
(`src/components/home/home-gate.tsx`) shows a visitor the landing card,
then the gallery once they press Explore, remembered for the visit in
`sessionStorage` (`src/lib/visit.ts`). It decides "signed in" from
`firebaseUser`, never `appUser`, so a slow profile load never flashes the
landing card. Because `/` no longer sends anyone to `/login?signedout=1`,
`HomeGate` drops a stale cookie itself: once per visit, after Firebase has
loaded and found no one, it posts to `/api/auth/logout`. Without that, the
proxy would send a stale cookie holder from `/login` back to `/` for ever.
`AuthGate` still sends `/dashboard` and `/admin` to `/login?signedout=1`.

Guest mode is gone. A visitor is simply nobody signed in. Contact details,
saving and the top bar's "Sign in" open one sign-in popup
(`SignInPopup`, mounted once in `Providers`, opened through
`useSignInPrompt`). The same popup opens by itself 30 seconds after a
visitor first reaches the gallery, once per visit; any popup seen before
then counts as that one. The timer only looks again when something it
depends on changes, so `HomeGate` nudges it (`noteGalleryReached`) when
Explore is pressed; without that nudge the timer never started.
`.superpowers/sdd/2026-09-18-creator-invites/open-gallery-walk.mjs` walks
all of this in a real browser.

# Pictures in the application

A picture is uploaded the moment it is picked and shrunk, not when the
application is submitted. Submitting used to send every picture one after
another, two round trips each, which measured 20.6 seconds for eight
pictures against staging while the person watched a button spinner. Now
Submit only writes the two documents, about a second.

The uploads are owned by the wizard, in `useUploadRunner`, never by a
picture slot. A slot belongs to one step and is thrown away the moment
somebody moves to the next, so a slot that owned its upload would lose the
result exactly when a person fills the form at a normal pace. Each slot
carries a `token` instead, and `placeUploadedUrl` in
`src/lib/apply/uploads.ts` puts a finished upload back by token rather than
by position. When no slot carries that token any more the result is dropped
on purpose: the picture was removed or replaced while it was in the air, and
writing it back would bring a deleted picture back to life.

Submit refuses while any picture failed, names how many, and returns to the
Uploads step, because a picture with no address would otherwise vanish from
the application without a word. It waits for anything still going up and
says so on the button.

This trades the wait for rubbish in storage: a picture that is removed,
replaced or simply abandoned halfway through the form is already uploaded
and nothing points at it. The browser cannot tidy up, and must not be able
to: `storage.rules` grants create and no delete, so that nobody can wipe the
pictures on their own live profile. `scripts/sweep-orphan-uploads.mjs` does
the tidying with the Admin SDK. It reports and deletes nothing unless given
`--delete`, skips anything younger than seven days (a half-finished
application is still holding those), and needs `--yes-production` on top of
`--delete` before it will touch production. Run it there only after reading
what the report lists.

Links stored before the form checked them can stop a person editing at all.
The Links and Uploads steps require a full address, so a record holding
something like "my site" refuses to go past a step the person did not come
to change, and the same value renders as a dead link on their profile.
`scripts/clean-bad-links.mjs` mends what it can (a missing `https://`) and
clears only what is not an address in any reading, writing everything it
touches to a dated file first so a person can still be told what their
record used to say. It reports unless given `--write`, and production needs
`--yes-production` as well. Its idea of an address must keep agreeing with
`isWebLink` and `isInstagram` in `src/lib/apply/schema.ts`;
`scripts/clean-bad-links.test.mjs` compares the two directly. Run on staging
2026-09-20, one record. Production has not been done.
