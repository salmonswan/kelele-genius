# The Kelele CMS stack

This directory holds the Directus stack that the Kelele Genius site reads its
content from. It runs on the shared Contabo host at `62.169.31.146`, in
`/root/kelele_cms`. The ssh alias is `newvps`.

## What runs

Three containers, one Docker project, one network on `10.95.0.0/24`.

| Container | Image | Port on the host |
|---|---|---|
| `kelele-cms-postgres` | `postgres:17-alpine` | none, it is internal only |
| `kelele-cms-directus-prod` | `directus/directus:11.17.4` | `127.0.0.1:8055` |
| `kelele-cms-directus-staging` | `directus/directus:11.17.4` | `127.0.0.1:8057` |

Both Directus ports are bound to loopback. The shared nginx is what puts them
on the internet. Port `8056` belongs to a different project on this host. Do
not use it.

The one Postgres container holds two databases, `directus_prod` and
`directus_staging`. The second one is created on first boot by
`init/create-staging-db.sh`. Postgres runs that script only while the data
volume is empty, so it is a bootstrap and not a migration. If you need the
staging database on an existing volume, create it by hand with `psql`.

Uploads live in two separate volumes, one per instance. That is deliberate.
A shared volume would let a staging edit replace a file the live site is
serving.

## The Docker project name

Always name the project on the command line:

```bash
docker compose -p kelele-cms up -d --wait
```

The host runs more than thirty unrelated sites behind one Docker daemon. A
bare `docker compose` command run from the wrong directory recreates another
project's containers. Never prune volumes or networks on this host.

## Secrets

No secret is ever committed here. `.env.example` lists names only. The real
values live in `pass` and the server reads them from `/root/kelele_cms/.env`,
which is mode 600 and is excluded from every rsync.

| Variable | `pass` entry |
|---|---|
| `POSTGRES_PASSWORD` | `fikia/kelele-cms/postgres-password` |
| `DIRECTUS_SECRET_PROD` | `fikia/kelele-cms/directus-secret-prod` |
| `DIRECTUS_SECRET_STAGING` | `fikia/kelele-cms/directus-secret-staging` |
| `DIRECTUS_ADMIN_PASSWORD_PROD` | `fikia/kelele-cms/admin-password-prod` |
| `DIRECTUS_ADMIN_PASSWORD_STAGING` | `fikia/kelele-cms/admin-password-staging` |

`DIRECTUS_ADMIN_EMAIL` is not a secret and is set directly in the server
`.env`.

Every credential in the compose file is written `${VAR:?}`, with no default.
A stack that starts quietly on a placeholder password is worse than one that
refuses to start.

## Deploying a change

Copy the directory up, then bring the project up. `.env` stays on the server,
so it is excluded.

```bash
rsync -az --delete --exclude='.env' deploy/cms/ root@62.169.31.146:/root/kelele_cms/
ssh newvps 'cd /root/kelele_cms && docker compose -p kelele-cms up -d --wait'
```

Check both instances answer afterwards:

```bash
ssh newvps 'curl -s http://127.0.0.1:8055/server/health; echo
curl -s http://127.0.0.1:8057/server/health; echo'
```

Each should print `{"status":"ok"}`.

## Backups

Dump a database out of the running Postgres container:

```bash
ssh newvps 'docker exec kelele-cms-postgres pg_dump -U directus directus_prod \
  | gzip > /root/backups/kelele-cms-prod-$(date +%F).sql.gz'
```

Swap `directus_prod` for `directus_staging` to dump the other one. The dump
covers the database only. Uploaded files live in the two upload volumes and
need their own copy:

```bash
ssh newvps 'docker run --rm \
  -v kelele-cms_kelele_cms_uploads_prod:/data:ro -v /root/backups:/out alpine \
  tar czf /out/kelele-cms-uploads-prod-$(date +%F).tar.gz -C /data .'
```

## Restoring

Restore into an empty database. Drop and recreate it first, or the restore
lands on top of existing rows.

```bash
ssh newvps 'gunzip -c /root/backups/kelele-cms-prod-2026-09-17.sql.gz \
  | docker exec -i kelele-cms-postgres psql -U directus -d directus_prod'
```

Restart the matching Directus afterwards so it reconnects cleanly:

```bash
ssh newvps 'cd /root/kelele_cms && docker compose -p kelele-cms restart directus-prod'
```

Only ever restart containers in this project. Never restart a shared service
on this host.

**A backup counts only once the restore has been practised.** Take a dump,
restore it into a throwaway database on the same Postgres, and confirm
Directus starts against it and shows the content. Until someone has done that
at least once, the backup is an untested assumption, not a recovery plan.
