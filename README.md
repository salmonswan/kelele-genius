This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Environments

| | URL | branch | Firebase project | Sanity dataset | server directory | port |
|---|---|---|---|---|---|---|
| production | https://genius.kelelecollective.org | `main` | `kelele-genius` | `production` | `/root/kelele_web_next` | 8032 |
| staging | https://genius-staging.fikia.app | `develop` | `kelele-genius-staging` | `staging` | `/root/kelele_web_next_staging` | 8035 |
| local | http://localhost:3000 | any | `kelele-genius-staging` | `staging` | n/a | 3000 |

Both run on the shared Contabo host (`62.169.31.146`), bound to loopback and
reverse-proxied by the shared nginx. Neither container is reachable from the
internet directly.

Staging has no password wall since 2026-09-19. It still sends
`X-Robots-Tag: noindex` and a robots.txt that disallows everything, so search
engines keep out. To put the wall back, restore the two `auth_basic` lines in
the `location /` block of the staging nginx site; the password is in `pass` as
`fikia/kelele-staging/basic-auth` and the file `/etc/nginx/.htpasswd-genius-staging`
still holds it.

Local development points at the staging Firebase project. Nothing you do
locally can reach production data, and it should stay that way.

### Deploying

Push to `develop` to deploy staging. Merge `develop` into `main` to deploy
production. Both run through GitHub Actions, which rsyncs the checkout to the
server and builds there.

Each workflow asserts which Firebase project its built bundle points at. The
project id is inlined at build time, so a wrong build arg is invisible at
runtime and only detectable in the built assets.

To deploy by hand, ssh to the server, cd to the environment's directory and run
`docker compose up -d --build`. The `.env` file in that directory is what makes
it that environment, so there are no flags to remember and no way to aim one
environment's config at the other's containers.

`NEXT_PUBLIC_*` values are inlined into the client bundle at build time.
Changing one requires a rebuild, not a restart.

### Host constraints worth knowing

The shared host has exhausted Docker's default address pools, so each
environment declares its own subnet in `.env` (`DOCKER_SUBNET`) rather than
letting the daemon allocate one. The next project deployed to that host will
hit the same wall; the real fix is expanding `default-address-pools` in
`/etc/docker/daemon.json`, which needs a daemon restart and a maintenance
window.

`COMPOSE_PROJECT_NAME` is also set explicitly in each `.env`. Production's live
project is named `kelele-web-next`, which is not what the current compose
version derives from `/root/kelele_web_next`, and the mismatch would make
compose build a second project beside the running one.

### Firebase rules

`firestore.rules`, `firestore.indexes.json` and `storage.rules` in this repo are
the source of truth for both projects. Deploy with:

```bash
npx firebase-tools deploy --only firestore:rules,firestore:indexes,storage --project staging
npx firebase-tools deploy --only firestore:rules,firestore:indexes,storage --project prod
```

Always deploy to staging and verify before deploying to prod.

## Content (CMS)

Blog posts, the About page copy, FAQ entries and team members are edited in
Sanity, not in code. The studio is embedded in this app at `/studio`:
https://genius.kelelecollective.org/studio in production and
https://genius-staging.fikia.app/studio in staging (staging also sits behind
the HTTP basic auth described above, so an editor needs both that password
and a Sanity login to reach it there).

Editors sign in with their own Sanity account. That login has nothing to do
with Firebase Auth and nothing to do with the staging basic-auth password;
the three are separate gates that happen to sit in front of the same app.
Publishing a change in the studio updates the live site within seconds, with
no deploy and no developer involved.

The Sanity project id is `4gcqv0s2`. It is not a secret: it is inlined into
the client bundle and appears in every API request the browser makes, so
treating it as one would be theater. Each environment reads its own dataset,
matching the Firebase split (see the Environments table above): production
reads the `production` dataset, staging and local development both read
`staging`.

### Legal documents

The legal pages, `/terms` and `/privacy`, are edited in Directus, in the
`legal_documents` collection. They used to stay in code, because git kept a
record of exactly what wording was live when. The collection keeps that record
instead.

Every row is one version of one document. `kind` is `terms` or `privacy`, and
the site shows the newest published version of each kind, by `published_at`.
The page's "Last updated" line is that date, shown as month and year in
Kampala time. `change_note` says why a version changed. It is internal: the
page never shows it, and the public API cannot read it.

**A published version is never edited, only replaced.** If a published version
could be changed in place, the list of versions would stop being a true record
of what was live when, and nothing would show it. So the Content editor can
edit a version only while its stored status is still `draft`. Publishing is the
last edit a version ever gets. Editors cannot delete any version either, since
a deleted version is a hole in the record. To change the wording, create a new
version, set its date, and publish it. The old one stays.

`published_at` is required on every version, drafts included, and the column
is NOT NULL. That is the only rule that also holds for an administrator and for
an update that changes the status alone.

Administrators can still edit or delete a published version. Do not. Directus
keeps a revision of every change, but a revision is not the record the site
reads.

The first version of each was moved from the code by
`scripts/migrate-legal.mjs`, word for word, dated 1 April 2026. The HTML it
used is kept in `scripts/legal-first-versions`. If the CMS cannot be reached,
or holds no published version of a kind, the page says it is temporarily
unavailable and returns 200. It never returns 404.

### CORS origins

This is the failure mode that is invisible until it bites: the studio talks
to the Sanity API from whatever origin it is loaded on, and Sanity refuses
any origin that is not registered against the project. An origin that is not
registered shows the studio as "This Studio isn't connected to your project
yet" with no other clue. Currently registered:

- https://genius.kelelecollective.org
- https://genius-staging.fikia.app
- http://localhost:3000
- http://localhost:3004

A new origin, a preview deploy or a different local port, has to be added at
https://www.sanity.io/manage/project/4gcqv0s2/api/cors before the studio will
load there.

### How publishing reaches the live site

`/about`, `/blog` and `/blog/[slug]` render on every request and read from
Sanity's CDN, so a publish is visible the next time someone loads the page.
Measured latency from publish to visible change was 1 to 2 seconds on
staging and about 5 seconds on production.

This wasn't the first design. ISR with tagged revalidation was tried first
and appeared not to invalidate reliably in this standalone deployment. That
diagnosis was wrong: a later check ran the real `.next/standalone/server.js`
with `NEXT_PRIVATE_DEBUG_CACHE=1` and confirmed both `revalidateTag` and
`revalidatePath` correctly expired the entry and re-rendered the page, and
that the build does emit the Sanity tag on the page's cache entry. The actual
cause was a race with Sanity's CDN: the published fetch used `useCdn: true`,
which reads from `apicdn.sanity.io` and is eventually consistent. The webhook
fired within a second of publishing, the tag expired, the re-render's fetch
hit the CDN before it had caught up, and the still-stale value got cached
again for a full hour. So the affected pages were made dynamic instead and
the fetch itself was changed to skip caching, which sidesteps the race
entirely. The tradeoff is a Sanity CDN request on every page view of those
routes, which is comfortably inside the free plan's 1M CDN requests a month
at this site's traffic.

Restoring caching is possible but means fixing the CDN race first, not
re-adding tag invalidation, which was never broken: for example `useCdn:
false` on the published path, or `cacheMode: 'noStale'`.

A Sanity webhook, configured per dataset in the Sanity console, still calls
`/api/revalidate` on each environment and revalidates the relevant cache
tags. It's kept as belt and braces in case caching is reintroduced later, but
it is not what makes publishing visible today; that's the per-request fetch
above. The webhooks are not tracked in git, so if content ever stops
updating, check the webhook configuration in the Sanity console first,
alongside `docker logs <container> | grep '\[revalidate\]'` on the relevant
server.

Staging and production share one Sanity project, distinguished only by the
`SANITY_REVALIDATE_SECRET` each webhook signs with. The two secrets must be
set to different values: this is inert today because the routes are
uncached, but the moment caching comes back, a staging publish signed with
production's secret would revalidate production's cache.

### Content migration

Existing copy was ported into Sanity with a one-off script, kept here for
reference if a dataset ever needs to be reseeded:

```bash
NEXT_PUBLIC_SANITY_PROJECT_ID=4gcqv0s2 SANITY_WRITE_TOKEN=<editor token> node scripts/migrate-content.mjs --dataset <staging|production>
```

The write token is passed inline on the command line and is never stored in
any `.env` file.

### Free plan limits, accepted deliberately

- **Datasets are public.** Anyone who reads the project id, which is public
  by necessity, can query the dataset directly. Published content is public
  anyway, but this also means unpublished drafts are publicly readable.
- **Only Administrator and Viewer roles exist.** Viewer cannot edit, so every
  editor has to be an Administrator, which also lets them change schemas and
  invite other users.

Move to the Growth plan when either of those stops being acceptable: when a
draft must genuinely stay confidential before publication, or when someone
needs edit access without administrative rights. Upgrading requires no
migration.
