# Staging Environment Design

Date: 2026-08-04
Status: approved, pending implementation plan

## Problem

The project has one environment. Every change goes straight to
`genius.kelelecollective.org` and there is nowhere to verify a build against
real infrastructure before users see it.

The data situation is worse than the deploy situation. `.env.local` and
`.env.production` both point at the Firebase project `kelele-genius`, so local
development reads and writes production auth users, Firestore documents and
Storage objects. A seeded test user, a stray signup during manual testing, or a
bad write from a work-in-progress branch lands in the live database.

## Goals

- A staging deployment that mirrors production in build, runtime and rules.
- Full data isolation: nothing done in staging or local development can touch
  production data.
- A promotion path where code reaches production only after running on staging.
- No manual shell steps that a person has to remember correctly.

## Non-goals

- Byte-identical artifact promotion. Staging and production are built
  separately (see Decision 4). Staging validates the code, not the exact image.
- Firebase emulators for local development. Local points at the staging cloud
  project instead.
- Preview environments per pull request.

## Decisions

1. **Separate Firebase project.** Staging gets `kelele-genius-staging` with its
   own Auth, Firestore and Storage. Sharing the production project would leave
   test data in the real database, which is the main problem being solved.

2. **Promotion via GitHub Actions on push.** `develop` deploys staging, `main`
   deploys production. Automatic beats a script someone has to remember to run.

3. **Staging is gated.** `genius-staging.fikia.app` behind nginx basic auth,
   with noindex headers and a disallow-all robots.txt, so an unreleased product
   is not publicly readable or indexable.

4. **Build once per environment.** `next build` inlines `NEXT_PUBLIC_*` values
   into the client bundle, so a single image cannot serve two Firebase
   projects. The alternative, moving public config to runtime injection, is a
   real refactor of `src/lib/firebase/client.ts` and the root layout, and it
   blocks the pipeline until it is done. Deferred.

5. **Build on the Contabo host over SSH.** Same command path as a manual
   deploy, no registry and no extra credentials. Costs a few minutes of CPU on
   a shared box per deploy.

6. **Staging lives on fikia.app.** Production stays on
   `genius.kelelecollective.org`. Staging uses `genius-staging.fikia.app`,
   matching `amani-staging.fikia.app`, `leadgen-staging.fikia.app` and
   `ugacoftrace-staging.fikia.app` already on this host. The deciding factor is
   DNS: fikia.app is at Porkbun with an API, while kelelecollective.org is at
   Hoststar with no reachable API, which would make the staging DNS record a
   manual panel step.

## Architecture

### Firebase

New project `kelele-genius-staging`, provisioned with the same Auth providers,
Firestore and Storage as production. Its service account JSON goes to
`/root/kelele_web_next_secrets/kelele-genius-staging-sa.json`, mounted
read-only into the container exactly as production's is.

The repo has no `firebase.json` today, so security rules and indexes exist only
in the Firebase console. Creating a second project by copying console settings
by hand guarantees drift, and a staging environment whose rules differ from
production is worse than no staging at all: it gives false confidence. So this
work adds to the repo:

- `firebase.json`, `.firebaserc`
- `firestore.rules`, `firestore.indexes.json`
- `storage.rules`

seeded by exporting what production has now, and both projects are deployed
from that single source going forward.

### Build and environment plumbing

Current behaviour: `.dockerignore` excludes `.env.local` but not
`.env.production`, so `COPY . .` puts it in the build context, `next build`
auto-loads it because `NODE_ENV=production`, and the values are both inlined
into the bundle and baked into an image layer.

Changes:

- `.dockerignore` excludes `.env*` outright, keeping env files out of image
  layers.
- The builder stage declares an `ARG` and matching `ENV` for each
  `NEXT_PUBLIC_` variable, so the values arrive explicitly as build args rather
  than through a file that happens to be present.
- `docker-compose.yml` is parameterised: `${CONTAINER_NAME}`, `${APP_PORT}`,
  `${FIREBASE_SA_FILE}`, and `build.args` sourced from the env file. Runtime
  variables continue to come from `env_file`.

One compose file serves both environments. Which environment you get is
entirely a function of which env file sits beside it.

`CONTAINER_NAME` is set to `kelele-web-next` for production so the existing
container keeps its name and the change causes no rename churn.

### Server layout

| | directory | container | port | env file |
|---|---|---|---|---|
| production | `/root/kelele_web_next` | `kelele-web-next` | 8032 | `.env` |
| staging | `/root/kelele_web_next_staging` | `kelele-web-next-staging` | 8035 | `.env` |

Two sibling directories, each holding the same `docker-compose.yml` and its own
`.env`. Compose auto-loads `.env` and derives the project name from the
directory name, so a bare `docker compose up -d` in either directory is
correct. There is no flag combination to remember and no way to aim staging
config at production containers, which is the failure this layout exists to
prevent.

Env files are managed on the server and never rsynced or committed. Port 8035
is confirmed free.

Staging runs a production build (`NODE_ENV=production`) with
`NEXT_PUBLIC_COMING_SOON=false`, so testers see the real application rather
than the coming-soon screen, regardless of what production is showing.

### nginx

New vhost file for `genius-staging.fikia.app` proxying to `127.0.0.1:8035`,
added as its own file and applied with `nginx -s reload`. Never a restart: this
nginx fronts more than thirty unrelated sites.

The vhost carries:

- basic auth against `/etc/nginx/.htpasswd-genius-staging`
- `add_header X-Robots-Tag "noindex, nofollow" always;`
- `location = /robots.txt` returning `User-agent: *\nDisallow: /`

The password hash is generated with `openssl passwd -apr1`, because `htpasswd`
is not installed on the host and adding packages to a shared server for one
site is not worth it.

Certbot issues the certificate after DNS resolves.

### CI

Two workflows, same shape, differing in branch, target directory and URL:

1. checkout
2. rsync to the server over SSH, excluding `.env`, `node_modules`, `.next`,
   `.git`
3. `docker compose up -d --build` in the target directory
4. curl the public URL and fail the job on anything but 200

A failed `npm run build` aborts the compose build before any container is
recreated, so a broken commit cannot take an environment down.

GitHub secrets: the SSH private key and the host. Nothing else. All Firebase
values stay in server-side env files, out of GitHub entirely.

### Local development

`.env.local` repoints to `kelele-genius-staging`. This is one file edit and it
is the single largest safety improvement in this design: everyday local work
stops touching production data.

`.env.example` gains comments explaining which project each env file targets.

## Prerequisites

1. ~~Porkbun DNS record.~~ Done 2026-08-04: `genius-staging.fikia.app` A record
   to `62.169.31.146`, TTL 600, Porkbun record id 571133989. Verified
   resolving.
2. Firebase project `kelele-genius-staging` created, and its service account
   JSON downloaded. Needs the user's Google account. Can be driven through the
   Firebase CLI once authenticated. Blocks everything downstream of the
   container starting.
3. A username and password for the staging basic auth wall. Blocks the nginx
   vhost.

## Verification

Not complete until all of the following are observed:

- `genius-staging.fikia.app` returns 401 without credentials and 200 with them.
- `curl -I` on staging shows the `X-Robots-Tag` header, and `/robots.txt`
  returns the disallow-all body.
- A signup performed on staging creates a user in the `kelele-genius-staging`
  Firebase project and zero new users in `kelele-genius`.
- Local `npm run dev` signup also lands in the staging project only.
- `genius.kelelecollective.org` serves 200 throughout, and the other sites on
  the shared host are unaffected by the nginx reload.
- Pushing to `develop` deploys staging without manual intervention; merging to
  `main` deploys production.

## Risks

- **DNS wildcard masks reality.** `*.fikia.app` resolves to Porkbun parking, so
  `genius-staging.fikia.app` already returns an address today. Certbot will
  fail until the explicit A record exists and propagates. DNS must land before
  TLS is attempted.
- **Build load on a shared host.** A Next.js build competes for CPU with the
  other applications on this box for a few minutes per deploy. Acceptable, but
  worth revisiting if deploys become frequent.
- **Rules export fidelity.** The seeded `firestore.rules` and
  `storage.rules` must match what production currently enforces. Export and
  diff them against the console before deploying to either project, since a
  wrong export would silently weaken production rules on the next deploy.
- **Staging is not the production artifact.** Per Decision 4, the images are
  built separately. A defect caused purely by build-time configuration could
  pass staging and fail production.
