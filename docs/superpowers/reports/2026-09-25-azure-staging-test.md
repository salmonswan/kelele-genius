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

## Invite attempt limit, 2026-10-02

The app now counts invite tries itself: five in any 60 seconds per address,
shared by `/api/invites/check` and `/api/invites/redeem`. Staging runs image
`genius-web:5dbc8a1` with `INVITE_SOURCE=ingress`. The design is in
`docs/superpowers/specs/2026-10-02-invite-attempt-limit-design.md`.

### Tested

- **Abuse.** `scripts/check-invite-limit.sh` sent 20 wrong codes in 24
  seconds, each on its own connection. Tries 1 to 5 were let in. Tries 6 to
  20 were refused by the app with 429.
- **A forged address buys nothing.** Three more tries straight afterwards
  carried `X-Forwarded-For: 203.0.113.9`. All three were refused. The app log
  showed the same key as before, so the forged value was ignored.
- **The key is the caller's real address.** The key in the app log matches
  the SHA-256 of this machine's public IPv4 address.
- **The allowance comes back.** A single try some hours later was let in.
  The exact boundary (refused at 59.999 seconds, let in at 60) is covered by
  the emulator test, not by a live test.
- **Normal use, in a real browser.** Chrome, driven by
  `.superpowers/sdd/2026-10-02-invite-attempt-limit/normal-use.mjs`, opened
  `/apply`, entered two wrong codes, then a good one. The page made exactly
  four counted calls: three checks (400, 400, 200) and one redeem (200). No
  429. The application wizard opened on its first step. The app log shows the
  same four, `admitted n=1` to `n=4`, under one key.
- **Cleanup rule.** The time-to-live rule on `inviteAttempts.expiresAt` was
  deployed to the staging project.

The walk made one invite and one account on staging and deleted both.

### Not tested

- Nobody watched a count document being deleted by the cleanup rule.
- The new message for a 429 straight after signup was not seen on screen.
- The invite-code-only screen (`invite-code-step.tsx`) was not walked.
- No phone, and no accessibility tool.

### What went wrong on the way

- **The first abuse run reported a failure that was not one.** It let in 9
  of 20. The run had taken 96 seconds, so earlier tries had left the 60
  second window and later ones were rightly let in. The script counted tries
  and ignored the clock. It now fails only when six tries are let in inside
  one minute, and judges an exact count only when the run fits in 55 seconds.
- **The slowness was this machine, not staging.** Name lookups stalled for
  five seconds on about one request in three. Passing `-4` to curl removed
  it.
- **`date +%s%3N` printed nanoseconds and garbage here.** The script uses
  bash's own `EPOCHREALTIME` instead.

### One open question

A try sent while staging was asleep was counted under a different key from
every other try from this machine. It was one request, held while the app
woke up. The cause is not known. If the waking path reports an inside
address, everyone who wakes staging shares one allowance for that first
request. Production keeps one copy awake and reads a different header, so
this cannot happen there the same way. It has not been looked into.

### The odd key, looked into on 2026-10-02

One try sent while staging was asleep was counted under key `00f421cbd301`.
That key is the hash of `100.100.0.42`, an address inside Container Apps, not
the caller's. So while staging wakes from zero, the last value of
`X-Forwarded-For` is Azure's own, and every caller held during the wake shares
one allowance of five. Once awake, the key is the caller's again.

Found by hashing likely address ranges until one matched. The header itself
was never seen, so where the caller's real address sits in it during a wake is
not known. Not fixed. Production keeps one copy awake and reads a different
header, so it does not have this.

Two other keys in the log are explained. `9fb882024d5d` is `20.119.103.49`,
the pipeline's own check after a deploy. `c03cbfb25fd5` was every test on the
night of 2026-10-02 and was not matched to an address.

