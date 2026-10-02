# What the production move was tested against

Written 2026-09-28, covering Tasks 10 to 14 of
`docs/superpowers/plans/2026-09-25-azure-migration.md`.

Production infrastructure now exists on Azure and the production website and
CMS run there on their own Azure addresses. Nothing a real person can reach has
changed: `genius.kelelecollective.org` still points at Contabo, still runs the
old code, and still reads the old CMS.

## Covered

The two environments cannot reach each other. Production is `10.30.0.0/16` and
staging is `10.31.0.0/16`, in separate resource groups, with no peering between
them, and both databases refuse connections from the internet.

The production vault holds nine secrets. Only their names and lengths were
printed, never a value. Both Firebase key files on the laptop are now readable
only by their owner; the production one was readable by every account on the
machine before this.

The CMS content the site shows came across. Rather than reading the legal pages
in a browser, these rows were compared against Contabo: one about heading, five
FAQ entries, two team members, all identical, and both published legal
documents match by hash and by length. Nothing in the production CMS was
edited.

Corrected 2026-10-02: this paragraph used to say "every row" and "byte for
byte". The rows named above are the ones that were compared. No other
collection was, and the comparison was not rerun for this correction.

The website knows which environment it is. `/api/health` reports
`kelele-genius` and the production CMS address. The browser bundle carries
`kelele-genius` and contains no staging project id.

The key vault references resolved. `/api/invites/check` answers 400 with
`unknown` rather than 500, which is what a missing Firebase key would give.

The deploy identity can update both container apps and nothing wider. Its four
role assignments are scoped to the registry and to one container app each.
Nothing is scoped to a resource group or to the subscription.

The invite allow list was tested both ways, one layer below the admin screen:
the real `isEmailAllowed` run against the value the deployed app is actually
holding. Six cases pass, including that an unset list refuses even an allowed
address. No mail was sent and no invite was written. Production holds zero
invite documents.

Every content page answers and shows real content. `/about`, `/blog`, `/terms`
and `/privacy` all return 200, the about heading and all five FAQ questions
appear on the page exactly as the CMS holds them, and the terms page carries
its real title rather than the unavailable message.

Two older migrations have nothing left to do on production, checked in report
mode. The script's own guard was tested first by pointing it at the staging key
with the production project name, and it refused.

Production already carries the composite index the public directory query
needs, so that query will not break at the cutover.

## Not covered

The production Firestore rules were not deployed on 2026-09-28. The first
stage went out on 2026-10-02: see "First-stage rules, 2026-10-02" at the end.
No application has been submitted on production since, so that is still
untested.

Anything needing a signed-in browser: the application wizard end to end, Submit
with a failed picture, the admin screens, the reviewer screens, and two
reviewers scoring one application.

Whether a test invite email arrives in the inbox rather than in spam. Only the
allow list was tested, not delivery.

Whether a publish reaches the page on the Azure address. The check was started
and stopped when the password store's key timed out, before anything was
changed. The production CMS content was confirmed untouched afterwards.

The invite rate limit, both halves, was not covered on 2026-09-28. This used to
say it needed Front Door's domain validated. That was wrong: Front Door serves
on its own address without the custom domain, and the limit was tested there.
See "Invite attempt limit, 2026-10-02" below.

Nothing was tested on a phone, and nothing with accessibility tools.

## Defects found

`kv-genius-prod` is taken by a stranger. Key vault names are unique across the
whole of Azure, not just one subscription, so the plan was never entitled to
that name. Production's vault is `kv-genius-prod-fikia`. The plan also claimed
that changing one parameter file was enough and nothing else needed to know,
and that was false: five scripts built the name out of the environment instead.
They now ask one helper, so the claim is true. Fixed in `192718c`. (This used
to say six. The commit changed five scripts and added the helper.)

Production's CMS holds no uploaded files at all. The one file on disk is
Directus's own health check file, and the files table is empty. The plan's step
that opens every migrated file therefore passes without opening anything, which
is not evidence of anything.

The production publish webhook points at `genius.kelelecollective.org`, which
is still the old app. It becomes correct on its own when the name moves at the
cutover. It was left alone.

## Three places the plan is wrong

The plan expects the database address to contain `.private.`. The real value
does not, and staging reads the same way, so the expectation is wrong rather
than the build.

The plan checks which Firebase project the bundle carries by searching the home
page HTML. That value never appears there; it lives in a JavaScript chunk. The
check as written finds nothing and passes silently. It was done against the
chunks instead.

The plan expects three role assignments on the deploy identity. There are four,
because `7588e76` added a custom role that lets it start a build without
letting it delete images.

## Invite attempt limit, 2026-10-02

The app now counts invite tries itself, and proves a request came through
Front Door with a secret header. The design is in
`docs/superpowers/specs/2026-10-02-invite-attempt-limit-design.md`. Production
runs image `genius-web:465e6a2` with `INVITE_SOURCE=front-door`. Its site
address and invite allow list were read back first and kept as they were.

Still true: `genius.kelelecollective.org` points at Contabo. No real person
reaches any of this yet.

### What was changed

- One new secret, `front-door-origin-secret`, in `kv-genius-prod-fikia`. Its
  source is `pass kelele/azure/front-door-origin-secret`. No other secret was
  written or changed.
- The production app was rebuilt and redeployed. `FRONT_DOOR_ID` is gone.
- Front Door gained one rule that overwrites `X-Origin-Secret` on every
  request it forwards.

### Tested

- **The container app's own address refuses the invite routes.** `check`
  answered 404 with no extra header, with the real Front Door id, with a
  made-up secret, and with all three forged headers together. `redeem`
  answered 404 with the real Front Door id. Before this work the real id
  opened the route. `/api/health` there still answers 200.
- **Front Door overwrites a forged secret.** Three requests through Front
  Door carrying a made-up `X-Origin-Secret` answered 400, the same as three
  plain ones.
- **Exactly five.** Eight wrong codes on separate connections in 8 seconds:
  five let in, three refused by the app. On 2026-09-30 all eight passed.
- **A forged address buys nothing.** Two more tries carrying
  `X-Azure-SocketIP: 203.0.113.9` were refused. The app log shows one key for
  every try, and that key is the hash of this machine's real address.
- **The pages.** `/api/health`, `/`, `/about`, `/blog`, `/terms`, `/privacy`
  and `/login` answer 200 through Front Door.

The test left one count document in the production database. It was deleted,
and `inviteAttempts` is empty.

### Not tested

- No signed-in journey of any kind on production. No invite was made, checked
  with a good code, or used.
- The custom address `genius.kelelecollective.org` through Front Door.
- The allowance coming back after a minute, on production.
- Front Door's own limit taking part: it refused nothing in these runs.
- A count document being removed by the cleanup rule. The rule itself was
  deployed later on 2026-10-02 and read back, with
  `npx firebase-tools deploy --only firestore:indexes --project prod`. The
  one index production already had was left as it was.
- Changing the secret later, with the previous value still accepted.

### Defects found

- **The rule took about ten minutes to reach Front Door.** The deploy
  finished at 09:13:51 UTC. The invite route answered 404 through Front Door
  until about 09:23, and the script's last allowed try was the first to pass.
  One request with a made-up secret at 09:24:06 still got 404, from a server
  that did not have the rule yet. Ten seconds later three in a row passed.
  The script's ten minute wait is too short to rely on.
- **During that wait the invite routes are closed.** That is safe, and it did
  not matter today because nobody uses this address. After the cutover, a
  first-time deploy of the rule would close invites for those minutes. A
  change of secret would not, as long as the previous value is still set on
  the app.

## First-stage rules, 2026-10-02

Stage A of `docs/superpowers/plans/2026-09-20-production-cutover.md` ran:
the rules went to `kelele-genius` with the one invite gate line commented
out. The file in the repository was put back straight after, so it still
carries the gate.

### Tested

- The deployed rules were read back. They carry `application/`, `scores/`,
  `invites`, `applyGrants`, the permission helpers and `ownApplication`, and
  the gate line is commented out.
- The public directory query, run with no sign-in, returned one creator and
  no error. The count before the deploy was not taken, so this proves the
  query still works, not that the number is unchanged.
- With no sign-in, a plain read of `creators` and a read of `invites` were
  both refused with 403.
- `/`, `/login`, `/apply` and `/api/health` answer 200 on the Contabo site
  and through Front Door.

### Not tested

- Any signed-in read or write on production: an existing creator opening
  their dashboard, an admin opening the review screen, an application being
  submitted.
- The gate itself. It is not on production yet. It goes in after the switch,
  as Stage C.

## One application walked on production, 2026-10-02

The owner approved one run. A real browser went through Front Door's own
address with one throwaway account, one invite and one application named
"TEST please ignore". The script is
`.superpowers/sdd/2026-09-18-creator-invites/prod-apply-walk.mjs`. It refuses
without `--yes-production` and without the production key.

### Tested

- The join screen took the invite code and opened the application. The
  invite was marked used and the grant was written.
- Every step of the application, five pictures, and Submit. Submit without
  the terms box ticked was refused. With it ticked, Submit took 5.6 seconds.
- One creator record was saved, pending and private. The private answers and
  the terms time were in their own document, and none were on the creator
  record.
- The account became a creative and holds no powers.
- All five pictures were 2 MB or less.
- The pending profile answered 404 to a stranger.
- The applicant's dashboard opened and showed the application as Pending and
  Private. The screenshot was looked at.
- Four calls to the app's own routes, all 200: invite check, session, invite
  redeem, and the switch to creative.

### Cleaned up

Everything was deleted, and production was then searched. The account, the
creator record, the private answers, the grant, the user record, the invite,
the pictures and the count document are all gone. Creators are back at 1 and
invites at 0, the numbers from before the run.

### Not tested

- The admin and reviewer screens on production. That needs an account with
  admin power there, and none was made.
- Editing an application after it was sent.
- A failed picture, on production.
- Whether an invite email arrives. The invite was written straight to the
  database.
- The custom address, a phone, and accessibility tools.

### Seen

- Submit took 5.6 seconds on production against 1.5 on staging. One run
  each, so this is a note and not a finding.

## The switch, 2026-10-02

`genius.kelelecollective.org` moved to Azure at about 13:40 UTC. Sections
above that say the name still points at Contabo describe the days before.

### What was changed

- At Hoststar, the A record for `genius` (62.169.31.146) was replaced by two
  A records, 150.171.109.4 and 150.171.109.7, which are Front Door. Their
  lifetime is 3600 seconds.
- The production app was redeployed with a plain `deploy-web.sh prod`. It
  runs `genius-web:b3a3ffc`, its site address is the real name, and the
  invite allow list is `*`. Both were read back.
- `ewutung@gmail.com` was made an admin on production, at the owner's
  request. There are now two admins.

### Tested

- Both name servers and three public resolvers return the two new records.
- Under the real name, on each address: health, home, login, apply, about,
  terms, privacy and blog answer 200 with a valid certificate. `/admin`
  redirects when not signed in. Plain http redirects to https.
- The invite route answers 400 to an empty body under the real name, and
  the container app's own address still refuses it with 404.
- The owner signed in under the real name, opened the admin screen, sent an
  invite and cancelled an older one. Both show in the database.
- The invite email arrived, and its link opened the join screen under the
  real name.

### Not tested

- Using an invite to the end under the real name. The invite is still
  waiting and no grant was written. That step was walked on Front Door's own
  address earlier the same day.
- The reviewer screens, and a decision on an application, on production.
- A phone, and accessibility tools.

### Defects found

- **The name was empty for about an hour.** The plan said to change the A
  record to a CNAME. A CNAME cannot share a name with any other record, and
  `genius` also holds two TXT records for the invite email sender. The A
  record was deleted, the CNAME would not save, and new visitors got no
  answer until the two A records went in. The plan was wrong, and nobody
  listed the other records on the name before the change.
- **Production ran with two test settings until the switch.** The site
  address was the container app's own address and the allow list held two
  addresses. Invite links pointed at an address that refuses the invite
  routes. The pipeline only swaps the image, so it would never have fixed
  this. Fixed by the redeploy above.
- **A saved address hides the switch.** The owner's browser kept reaching
  Contabo, where the old code does not know `isAdmin`, so the admin screen
  would not open. Clearing the machine's saved answers fixed it. Other
  visitors can be in the same position for up to a day.

### The invite gate, same day

The rules went out again at about 14:50 UTC with the gate line in, an hour
after the switch and not a day. The old site's log was read first: since the
switch only the owner's own browser had reached it. The log has no site
name in it, so visits were counted by referrer, which misses a first page
load.

Tested: the deployed rules were read back and carry the gate line. The
public directory query with no sign-in returns one creator and no error.
With no sign-in, a list of `creators`, `invites` and `applyGrants` and a
creator create are all refused with 403. The pages answer 200.

One invited application was then walked under the real name with
`prod-apply-walk.mjs`: invite, join screen, every step, five pictures,
Submit, dashboard. All checks passed, Submit took 3.0 seconds, and
everything was deleted afterwards. So an invited person can still apply with
the gate in, and an invite works to the end under the real name.

Not tested: the refusal on production. No signed-in account without a grant
tried to apply there. That was proven on staging with the same file.

Known cost: until the old record has expired everywhere, an uninvited person
who still reaches the old site and submits an application gets a raw error.

### Still owed

- The permission migration and the stored links cleanup.
- A lasting record for the name. Front Door's addresses are not promised
  fixed, and the certificate (valid to 2027-03-27) does not renew by itself
  without a CNAME.
- Turning off the old site on Contabo, after its access log shows visitors
  have stopped arriving.
