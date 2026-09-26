# What the Azure staging move was tested against

Date: 2026-09-26. Address: `https://genius-staging.fikia.app`, CMS at
`https://cms-staging.fikia.app`, both on Azure Container Apps. Commit
`853421e` on `develop`.

Read the "Not covered" section before treating any of this as a green light.
Most of the product needs a person signed in, and none of that was done.

## The screen tally

Fourteen screens exist in the code. The plan said fifteen, which was true
when it was written; `studio/[[...tool]]` went with Sanity on 2026-09-26.

| Screen | Tested |
|---|---|
| `(app)` | no, needs a signed-in session |
| `(app)/admin` | only the signed-out redirect to `/login` |
| `(app)/dashboard` | only the signed-out redirect to `/login` |
| `apply` | answers signed out; the wizard itself needs a session |
| `(app)/@modal/(.)profile/[id]` | no, needs a signed-in session |
| `(app)/profile/[id]` | yes, both halves of the visibility gate |
| `coming-soon` | answers, but the gate that sends people there is off |
| `login` | yes, renders, and all eight stale-cookie checks |
| `(public)/about` | yes, including a publish reaching it |
| `(public)/blog` | answers, but there are no posts to render |
| `(public)/blog/[slug]` | no, there are no posts |
| `(public)/privacy` | answers, and carries the noindex header |
| `(public)/terms` | answers, and carries the noindex header |
| `signup` | yes, renders, and all three cookie cases |

## Covered

**The stale cookie, both halves.** Ran
`.superpowers/sdd/2026-09-18-creator-invites/stale-cookie-check.mjs` against
the Azure address with a real browser. All eight checks pass: a forged stale
cookie lands on a rendered login screen rather than spinning, the cookie is
dropped, it settles rather than bouncing, the same holds arriving at
`/dashboard`, where the person was going is kept, and a cookie holder
arriving the ordinary way is still sent on with the cookie left alone. That
last one is the half that matters: the guard refuses the broken state without
refusing ordinary use.

**A profile that is not public returns a real 404, on the wire.** Eight ids
from the staging database:

| Record | Public | Status | Answer |
|---|---|---|---|
| `seed-verified-1` | yes | verified | 200 |
| `seed-verified-emerging-1` | yes | verifiedEmerging | 200 |
| `seed-verified-private-1` | no | verified | 404 |
| `seed-pending-1` | yes | pending | 404 |
| `seed-rejected-1` | no | rejected | 404 |
| `seed-notyet-1` | no | notYet | 404 |
| `seed-legacy-no-userid-1` | no | pending | 404 |
| `does-not-exist-at-all` | n/a | n/a | 404 |

Both halves again: the two records that should be readable are, and no URL
confirms that anyone else applied.

**The invite allow list refuses, and does not refuse the address it is for.**
The refusal path could not be driven end to end without an admin session, so
this was tested one layer down: the real `isEmailAllowed` function run
against the value Azure actually holds for the running app, which is
`ewutung@gmail.com,ewutung@fikia.ug`. It accepts both of those and the
upper-case form of one, refuses `nobody@example.com` and the empty string,
and an unset list refuses everything. No mail was sent and no invite was
written.

**A publish reaches the live page.** Changed one word of the About heading in
Directus by its API, then read the live page one second later. The new word
was there. Changed it back and confirmed the old word returned. The content
routes render per request, so nothing had to expire.

**A publish after twenty minutes idle.** Staging scales to zero, which the old
server never did, so this is the failure the plan was most worried about. Left
both apps alone from 14:37. The web app was down to zero replicas by 14:41 and
stayed there for the whole nineteen minutes that followed. At 15:00, with the
replica count still zero, changed the About heading again and loaded the page.

The first request answered 200 in **30.8 seconds** and carried the new
wording. The second answered in 0.5 seconds with the same wording. Changed the
heading back and confirmed the old wording returned. The publish arrived
through a cold start, which is what had to be proven.

Thirty seconds is the honest number and it is worth saying out loud. Both the
website and the CMS were asleep, so that request waited for two cold starts in
a row. Production will not do this: `deploy-web.sh` gives production a floor of
one replica and `deploy-cms.sh` does the same, so neither ever reaches zero
there. On staging it is the price of the app costing nothing while nobody is
using it.

**Every public path answers, and every one of them is hidden from search.**
Ten paths checked for both the status and the header: `/`, `/login`, `/signup`,
`/about`, `/blog`, `/privacy`, `/terms`, `/apply`, `/coming-soon` all return
200 with `x-robots-tag: noindex, nofollow, noarchive`. `/api/health` returns
200 with no such header, which is right: the proxy leaves `api` out of its
matcher on purpose and nothing indexes a health endpoint.

**A signed-out visitor is turned away from both protected screens.**
`/dashboard` and `/admin` each answer 307 to `/login`.

**The signup page handles all three cookie cases.** With a stale cookie and
the signed-out marker it renders with a 200 and sends back a cookie deletion.
With a stale cookie and no marker it sends the person on. With an invite code
in `next` it sends them to `/apply?code=...` rather than dropping the code,
which is the case that used to lose an invite.

**The picture host answers the new address.** A stored application picture
returns 200 to a request carrying `Origin: https://genius-staging.fikia.app`.
Cross-origin rules do not come into this: pictures are rendered as images,
and Next.js serves remote ones back through its own address, so no script
reads them across origins. The bucket has no CORS configuration and does not
need one.

**The things the move could have quietly broken, checked directly.**

- `INVITE_EMAIL_ALLOWLIST`, `INVITE_SENDER_ADDRESS`, `SITE_URL` and `NOINDEX`
  all carry the right values on the running app.
- `FRONT_DOOR_ID` is empty on staging, so the invite rate-limit guard stands
  aside as it is meant to. If it were set, every invite check would refuse.
- The Directus flow that calls `/api/revalidate` points at
  `genius-staging.fikia.app`, and its shared secret is the same one the site
  holds. Compared by hash, not by reading either value.
- The Azure email sender is real: the domain `genius.kelelecollective.org` is
  verified with SPF and DKIM, `invites` is a verified sender on it, and the
  stored connection string points at the `kelele-comms` resource.
- The Firestore rules and the Storage rules deployed on the staging project
  match `firestore.rules` and `storage.rules` in this repository byte for
  byte.
- The CMS holds what was restored: 5 FAQ entries, 2 team members, 2 legal
  documents, and the About and settings singletons.

## Not covered

Nothing below was tested. Every item needs either a signed-in browser
session, which means typing a password into a browser, or hardware nobody
here has.

- **Signing in and signing out for real.** Only the forged stale-cookie case
  was driven. No account was signed in on Azure.
- **An invite end to end.** No invite was created, no mail was sent, and the
  code screen was never given a real code. The pieces were each checked
  separately, which is not the same thing.
- **The application wizard.** No application was filled in or submitted on
  Azure, so nothing proves the two documents are written, that pictures
  upload as they are picked, or that Submit takes about a second.
- **Submit with a failed picture.** The refusal that names how many pictures
  failed and returns to the Uploads step is untested here.
- **A picture actually appearing on screen after upload.** The host answers
  the new address, which is not the same as watching one render.
- **The admin and reviewer screens.** Nobody opened `/admin` on Azure. The
  reviewer rules, the score sheet, and the rule that nobody reviews their own
  application were all left alone.
- **Two reviewers scoring one application.** Still never tested, on any
  environment, as has been true since it was built.
- **Anything on a phone.**
- **Anything with an accessibility tool.**
- **The rate limit.** There is no Front Door in front of staging, so there is
  nothing to test.
- **The blog post page.** There are no posts in the staging CMS, so
  `/blog/[slug]` has nothing to render. `/blog` itself answers.
- **The coming-soon screen.** The gate is off on staging.

## Defects found

None in this round.

Two things worth knowing, neither a defect:

- **The staging CMS has no blog posts.** `/blog` answers with an empty list.
  That came with the restored database and is not something the move broke.
- **`genius-staging.fikia.app` is not in the Firebase authorized domains for
  the staging project.** It never was. It does not matter, because the app
  signs people in with an email address and a password, and that flow does
  not check the domain. Adding a sign-in method that uses a redirect or a
  popup would make it matter immediately.

## One thing I did wrong

While reading the Directus flow that calls `/api/revalidate`, I printed its
operation configuration to the terminal to check the address it points at.
The configuration carries the shared secret as a header value, and my
redaction missed it, so `CMS_REVALIDATE_SECRET` for staging is now in this
session's transcript. Nothing was changed. Rotating it is a decision for
Solomon, not something to do unasked.
