# Moving Kelele Genius to Azure

**Status:** design, agreed 2026-09-25. Nothing built yet.

## Why

Everything this project runs sits on one shared Contabo box with about
thirty unrelated sites. That box is the cause of most of the trouble of the
past weeks: nginx that must never be restarted, a Docker daemon out of
address space, SSH on a port two of the user's networks block, and a
permission guard that refuses changes there for good reason. Microsoft
credits of 100,000 US dollars are available, so the hosting can move.

The aim is not only to move this project. The layout has to be one that
later Fikia projects drop into without being redesigned.

## What is being moved

On Contabo today:

| Thing | Where it runs |
|---|---|
| App, production | container on 127.0.0.1:8032, `genius.kelelecollective.org` |
| App, staging | container on 127.0.0.1:8035, `genius-staging.fikia.app` |
| Directus, production | container on 127.0.0.1:8055, `cms.fikia.app` |
| Directus, staging | container on 127.0.0.1:8057, `cms-staging.fikia.app` |
| Postgres | one container, databases `directus_prod` and `directus_staging`, about 74 MB |
| CMS uploads | two Docker volumes, about 8 KB |
| Firebase key files | `/root/kelele_web_next_secrets/` |

Nothing else on that host shares any of it. Unison runs its own Directus on
its own port with its own database.

## What is not being moved

**Firebase stays on Google.** It holds sign-in, the database and the
pictures, and `firestore.rules` is what decides who may read each document.
Azure has no equivalent: Cosmos DB has no per-document rules, so every read
and write now made from the browser would need a new server-side API. That
is a rewrite of the data layer and all access control, and it is the part
where a mistake exposes people's applications. At this size Firebase costs
close to nothing. Revisit it as its own project later, if ever.

Sanity stays where it is. It is already being removed from the code.

## Decisions taken

| Question | Decision |
|---|---|
| Firebase | stays on Google |
| Environments | production and staging, staging scales to zero |
| How containers run | Azure Container Apps |
| Region | South Africa North, the closest to Uganda |
| Production CMS address | its Azure address for now, custom name later |
| Staging addresses | under `fikia.app`, where DNS is at Porkbun and can be automated |
| The pending promotion | Azure production is built from the current code, so the promotion and the move are one event |

## Layout

One subscription, `db9ff67f-d735-4a59-803b-51516b5fb2a2`, on the Azure
account `ewutung@fikia.ug`.

| Resource group | Holds |
|---|---|
| `rg-fikia-shared` | image registry `crfikia`, logs workspace `log-fikia-shared` |
| `rg-genius-prod` | everything for production |
| `rg-genius-staging` | everything for staging |

Per environment, with `prod` or `staging` in place of `<env>`:

| Name | What it is |
|---|---|
| `cae-genius-<env>` | the Container Apps environment |
| `ca-genius-web-<env>` | the Next.js app |
| `ca-genius-cms-<env>` | Directus |
| `pg-genius-<env>` | managed Postgres, flexible server, burstable |
| `st<env>geniuscms` | storage account for CMS uploads |
| `kv-genius-<env>` | key vault |
| `vnet-genius-<env>` | network, so the database is not on the public internet |

Every resource carries tags `project=genius`, `env=<env>`, `owner=fikia`.
A subscription budget with alerts is set before anything else is built, so
credit use is visible early rather than at the end.

The convention for later projects: shared things in `rg-fikia-shared`, one
group per project and environment, names of the form
`<type>-<project>-<role>-<env>`.

## Secrets

Key Vault per environment. Each container app reads it with its own managed
identity, so no secret is stored in a file, in GitHub, or in a compose file.

| Secret | Used by |
|---|---|
| Firebase service account JSON | the app, server side |
| Azure email connection string | the app, for invites |
| Directus admin password and app secret | the CMS |
| Directus database password | the CMS |
| CMS preview and revalidate tokens | both |

`pass` on the laptop stays the master copy of anything a human needs.
The two Firebase key files stop existing as files on any server.

## Deploys

GitHub Actions signs in with a federated identity. No password or key is
stored in GitHub. Each run builds the image in Azure, pushes it to
`crfikia`, then points the container app at the new image.

`develop` deploys staging. `main` deploys production. That matches what the
project already does, so the rule that nothing reaches production untested
is unchanged.

The `NEXT_PUBLIC_*` values are build arguments, as they are today, because
Next.js bakes them into the browser bundle.

## Traffic

Production sits behind Azure Front Door. It carries the custom address and
gives the invite rate limit as a firewall rule on `/api/invites/check` and
`/api/invites/redeem`. That limit was required by the invites spec, was
never applied on Contabo, and Container Apps cannot do it alone.

Staging has no Front Door. Since 2026-10-02 it has the app's own count of
invite tries, the same as production. See
`2026-10-02-invite-attempt-limit-design.md`.

Attaching `genius.kelelecollective.org` needs two records at Hoststar, once.
That is the only step of the whole move that cannot be done from here.

## Moving the CMS data

1. `pg_dump` both databases on Contabo.
2. Restore into `pg-genius-prod` and `pg-genius-staging`.
3. Copy the uploads into blob storage and switch Directus to the blob
   driver, so uploads no longer live on a disk somebody must remember.
4. Check the legal pages render from the migrated content, including a
   publish reaching the live page.

The legal pages are versioned rows and are the record of what wording was
live when. Nothing is edited during the move, only copied.

## Order of work

1. Budget and alerts. Shared group, registry, logs workspace.
2. Staging: network, database, vault, both container apps, storage.
3. Move the staging CMS data. Test.
4. Deploy the app to staging from `develop`. Test the whole product.
5. Production: the same resources, built from the current code, reachable
   only on its Azure address.
6. Deploy the Firestore rules to the production Firebase project, which is
   the half of the pending promotion that Azure does not touch.
7. Move the production CMS data.
8. Test production on its Azure address while Contabo still serves real
   traffic.
9. Front Door, then the two records at Hoststar. Watch.
10. Two weeks later, decommission Contabo.

Steps 1 to 4 change nothing that anyone can see. Step 9 is the only moment
real users are affected.

## What gets tested, and how

Not "it deploys". Each of these is exercised against the real environment:

- Sign in, sign out, and the stale-cookie case that caused the loop.
- The application wizard end to end, including uploads and Submit.
- An invite: sent, received, redeemed, and the account able to apply.
- A profile that is not public returning a real 404.
- The legal pages, from migrated content, and a publish reaching the page.
- The rate limit, both halves: that a burst of guesses is refused, and that
  a real join is never refused. The second half is counted from the Front
  Door logs, not reasoned about.
- The admin and review screens, with an admin and with a peer reviewer.

Anything not covered is stated plainly in the report rather than left to
look finished.

## Going back

Contabo keeps running, untouched, for two weeks after the switch. Going
back is one DNS change. The Postgres dump is kept for the same period.
Decommissioning is deliberate and separate: remove the two vhosts, the
compose projects and the volumes for this project only, and nothing else on
that shared host.

## Cost once the credits are gone

Roughly 80 to 120 US dollars a month. Front Door is about a third of it,
the two databases about a quarter, the rest is the containers and the
registry. Against 100,000 dollars of credit this is years of runway, but
the figure belongs in writing now rather than as a surprise later.

## Left over, not part of this

- The DMARC record for the invite sender is still not added.
- The app has no reply address for invites, so replies go to a mailbox that
  does not exist. Small code change.
- Production still holds one test creator record, "Test Creative", which
  fills the background of every sign-in screen now that the sample records
  are gone.
- Two reviewers scoring one application has never been tested.
- Nothing has been tested on a phone or with any accessibility tool.
