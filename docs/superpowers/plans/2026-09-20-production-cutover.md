# Taking the creator invites and review work to production

**Status:** not started. Everything below has run on staging; none of it has
run on production.

**Why this document exists.** `AGENTS.md` carries three deploy orders written
at different times, and two of them cannot both be obeyed:

- the invite gate says deploy the app **before** the rules, or an uninvited
  person applying gets a raw Firestore error, because the code screen would
  not exist yet
- the private answers rule says deploy the rules **before** the app, or every
  submit fails to save, because the app writes that document on every submit

Both live in one `firestore.rules`, so one rules deploy cannot satisfy both.
Following the notes as they stood would break something whichever order was
picked. The resolution is to deploy the rules **twice**, with the app in
between, holding back one line the first time.

## What production has today

`main` is at `e0af26f`. `develop` is 68 commits ahead, 137 files, about
12,000 lines. Production's rules already carry the `review/` subcollection
and the owner-by-`userId` read, so the 2026-09-08 data exposure work is
there. Production's rules do NOT carry: `application/`, `scores/`,
`invites`, `applyGrants`, the `isAdmin`/`isReviewer` helpers, or
`ownApplication`.

`firestore.indexes.json` and `storage.rules` are unchanged from `main`, so
neither needs deploying.

## Before any of it

1. **The nginx rate limit is still missing on both vhosts.** The invites spec
   required it before the join screen shipped anywhere, and it never landed.
   `/api/invites/check` needs no sign-in and every request costs a Firestore
   read. Twenty unauthenticated guesses against staging on 2026-09-20 were
   all answered with no 429. Do this first, on both vhosts. See
   "The rate limit" below.

2. **The invite email is not configured on either server.** Neither
   `/root/kelele_web_next/.env` nor `/root/kelele_web_next_staging/.env`
   holds `AZURE_EMAIL_CONNECTION_STRING`, `INVITE_SENDER_ADDRESS`,
   `INVITE_EMAIL_ALLOWLIST` or `SITE_URL`. That is why the only tested path
   is the refusal: sending has never been possible anywhere. Set all four on
   staging, send one real invite to yourself and confirm it arrives, and only
   then set them on production. Without them the Invites tab refuses every
   send with a message naming the missing setting, which is a safe state but
   not a working one.

3. Confirm the two older migrations have nothing left to do. Both are
   idempotent and report without `--apply`, so this costs nothing:

   ```
   node scripts/backfill-creator-user-ids.mjs --project kelele-genius
   node scripts/migrate-creator-reviews.mjs --project kelele-genius
   ```

   `backfill-creator-user-ids` matters most: the owner read branch is
   `resource.data.userId == request.auth.uid`, so any creator record without
   `userId` locks its own owner out. If it reports work to do, apply it
   before Stage A, not after.

## Stage A: rules, without the invite gate

Edit `firestore.rules` and comment out the single line that gates a creator
create on an invite:

```
&& exists(/databases/$(database)/documents/applyGrants/$(request.auth.uid))
```

Leave everything else. Deploy:

```
npx firebase-tools deploy --only firestore:rules --project prod
```

This is the half that must precede the app: it adds `application/`, which
the new app writes on every submit, plus `scores/`, the permission helpers
and `ownApplication`. With the gate line out, an application from an
account with no invite still succeeds, exactly as it does on production
today, so nobody is refused during the window.

**Check:** the production site still loads, the directory still lists
creators, and an existing creator can still open their dashboard.

**Undo:** redeploy the rules from `main`.

## Stage B: the app

```
git checkout main && git merge --ff-only develop && git push
```

Watch the run, then check the live site: the directory, a public profile,
sign in, the dashboard, and the apply screen.

**Undo:** revert the merge and push; the deploy rebuilds the previous image.

## Stage C: rules, with the invite gate

Restore the line commented out in Stage A so `firestore.rules` matches what
is committed, and deploy the rules again. From here an application needs an
invite, and the code screen the app now has is what people meet.

**Check:** `node scripts/check-invite-rules.mjs` refuses any project but
staging, so it cannot verify production. Instead confirm by hand that a
signed-in account with no grant sees the code screen rather than an error.

**Undo:** comment the line out again and redeploy. This is a one-line,
seconds-long reversal, which is why the gate is the last thing in.

## Stage D: the permission migration

```
node scripts/migrate-admin-permissions.mjs --project kelele-genius
node scripts/migrate-admin-permissions.mjs --project kelele-genius --apply
```

Report first, read it, then apply. The rules and the app both still accept
the old `role == 'admin'` while this runs, so no admin is ever without
their powers. Only once every admin record carries `isAdmin` may those
legacy halves be dropped, and that is a later commit, not part of this
cutover.

**Check:** an admin still reaches the Admin panel, and a peer reviewer with
`isReviewer` reaches the Review panel.

## Stage E: the stored links

```
node scripts/clean-bad-links.mjs --project production
node scripts/clean-bad-links.mjs --project production --write --yes-production
```

Read the report before writing. Production will have more of these than
staging did, and some will be mendable (a missing `https://`), which staging
never exercised. Everything it touches is written to a dated file first.

## The rate limit

On the server, as root. The zone file:

`/etc/nginx/conf.d/genius-ratelimit.conf`

```
# Guessing an invite code is hopeless on its own (31^8 is about 850 billion),
# so this budget is not about guessing. Both invite routes answer without a
# sign-in and every request costs a Firestore read, so this caps what a
# stranger can spend. One zone shared by those two routes and nothing else:
# a flood against them must never lock anyone out of the rest of the site.
limit_req_zone $binary_remote_addr zone=kelele_invite:10m rate=5r/m;
```

Then in each vhost, immediately before `location / {`, with the port that
vhost already proxies to (staging 8035, production 8032):

```
    location = /api/invites/check {
        limit_req zone=kelele_invite burst=5 nodelay;
        limit_req_status 429;

        proxy_pass http://127.0.0.1:PORT;
        proxy_http_version 1.1;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location = /api/invites/redeem {
        limit_req zone=kelele_invite burst=5 nodelay;
        limit_req_status 429;

        proxy_pass http://127.0.0.1:PORT;
        proxy_http_version 1.1;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 280s;
        proxy_send_timeout 280s;
    }
```

Back the vhosts up first, then `nginx -t`, then `nginx -s reload`. Never
restart: more than thirty unrelated sites run behind this nginx.

**Test both halves, not just the one the feature is named after.** Abuse:
twenty fast wrong codes from one address, and 429s appear after the burst.
Normal use: a real person mistypes twice, then enters the right code and
finishes, with no 429 anywhere, and count the actual requests in
`/var/log/nginx/genius-staging.access.log` rather than reasoning about how
many there should be.

**A worry worth settling with the real number.** Five a minute is what the
spec asks for, and it is per address. Ugandan mobile networks put many
people behind one address, so several creators joining from the same
carrier in the same minute share that budget. A normal join spends two or
three. If the access log shows real joins costing more than about two, or
if anyone reports "too many tries" without having rushed, raise the rate
before blaming the user.

## What this plan does not cover

- Two reviewers scoring one application has never been tested end to end.
  The peer review check uses one reviewer.
- Nothing here has been tested on a phone, or with any accessibility tool.
- `scripts/check-invite-rules.mjs` and `check-application-rules.mjs` refuse
  any project but staging by design, so the production rules are confirmed
  by hand, not by those scripts.
