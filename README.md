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

| | URL | branch | Firebase project | server directory | port |
|---|---|---|---|---|---|
| production | https://genius.kelelecollective.org | `main` | `kelele-genius` | `/root/kelele_web_next` | 8032 |
| staging | https://genius-staging.fikia.app | `develop` | `kelele-genius-staging` | `/root/kelele_web_next_staging` | 8035 |
| local | http://localhost:3000 | any | `kelele-genius-staging` | n/a | 3000 |

Both run on the shared Contabo host (`62.169.31.146`), bound to loopback and
reverse-proxied by the shared nginx. Neither container is reachable from the
internet directly.

Staging is behind HTTP basic auth, username `kelele`. Ask Solomon for the
password.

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
