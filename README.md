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

| | URL | branch | Firebase project | runs on |
|---|---|---|---|---|
| production | https://genius.kelelecollective.org | `main` | `kelele-genius` | Contabo, `/root/kelele_web_next`, port 8032 |
| staging | https://genius-staging.fikia.app | `develop` | `kelele-genius-staging` | Azure Container Apps, `ca-genius-web-staging` |
| local | http://localhost:3000 | any | `kelele-genius-staging` | n/a, port 3000 |

Staging moved to Azure on 2026-09-25 and its CMS with it. Production still
runs on the shared Contabo host (`62.169.31.146`), bound to loopback and
reverse-proxied by the shared nginx, so its container is not reachable from
the internet directly. See
`docs/superpowers/plans/2026-09-25-azure-migration.md` for where the rest of
the move stands.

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

Blog posts, the About page copy, FAQ entries, team members and the legal
pages are edited in Directus, not in code. Directus runs on its own address,
not inside this app: `https://cms-staging.fikia.app` for staging. Editors sign
in there with a Directus account, which has nothing to do with Firebase Auth.

Each environment reads its own Directus, set by `NEXT_PUBLIC_CMS_URL`, which
is inlined into the client bundle at build time. Local development reads the
staging one. Never point it at production.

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

### How publishing reaches the live site

`/about`, `/blog` and `/blog/[slug]` render on every request and read Directus
directly, so a publish is visible the next time someone loads the page. No
deploy, no cache to expire, no developer involved.

`/api/revalidate` still exists and Directus still calls it on a publish. It
revalidates the relevant cache tags and is belt and braces in case caching
comes back; it is not what makes a publish visible today. It is authenticated
by the shared secret in `CMS_REVALIDATE_SECRET`, which Directus sends in a
header. Directus does not sign the body, so there is nothing to verify beyond
that secret. Staging and production must hold different secrets: this is inert
while the routes are uncached, but the moment caching returns, a staging
publish carrying production's secret would revalidate production's cache.

If content ever stops updating, check the Directus flow that calls the webhook,
then the app's logs for `[revalidate]`.

#### Why these routes are dynamic, and the mistake worth not repeating

This was not the first design. ISR with tagged revalidation was tried first and
appeared not to invalidate reliably. That diagnosis was wrong: a later check
ran the real `.next/standalone/server.js` with `NEXT_PRIVATE_DEBUG_CACHE=1` and
confirmed both `revalidateTag` and `revalidatePath` correctly expired the entry
and re-rendered the page. The actual cause was a race with the CMS of the day,
Sanity, whose CDN is eventually consistent: the webhook fired within a second
of publishing, the tag expired, the re-render's fetch hit the CDN before it had
caught up, and the still-stale value was cached again for a full hour.

Directus has no such CDN in front of it, so that specific race is gone. The
lesson is not. Do not add caching back to `src/cms/fetch.ts` or make these
routes static without proving end to end that a publish still reaches the live
page. The failure is silent: the build succeeds, the page renders correctly,
and it simply goes stale.

Sanity itself was removed from this repository on 2026-09-26, along with the
embedded studio, `src/sanity/`, and its three npm packages. The Sanity project
still exists at sanity.io and still holds the original copy, so nothing was
lost, but no code reads it.
