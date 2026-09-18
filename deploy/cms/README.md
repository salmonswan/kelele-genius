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
volume is empty, so it is a bootstrap and not a migration. On a volume that
already has data the script will not run again, so create the database by
hand:

```bash
ssh newvps 'docker exec -i kelele-cms-postgres psql -U directus -d postgres \
  -v ON_ERROR_STOP=1 -c "CREATE DATABASE directus_staging OWNER directus;"'
```

Uploads live in two separate volumes, one per instance. That is deliberate.
A shared volume would let a staging edit replace a file the live site is
serving.

| Instance | Uploads volume |
|---|---|
| production | `kelele-cms_kelele_cms_uploads_prod` |
| staging | `kelele-cms_kelele_cms_uploads_staging` |

Those names carry the compose project name as a prefix, which Docker adds. They
are only correct while the project is `kelele-cms`.

## The Docker project name

Always name the project on the command line:

```bash
docker compose -p kelele-cms up -d --wait
```

The host runs more than thirty unrelated sites behind one Docker daemon. A
bare `docker compose` command run from the wrong directory recreates another
project's containers.

There is a second protection, and it is the stronger of the two: the server
`.env` sets `COMPOSE_PROJECT_NAME=kelele-cms`, and compose reads that whenever
it runs inside `/root/kelele_cms`. So a bare command in that one directory is
in fact safe. Name the project anyway. The habit is what protects you in every
other directory, where nothing pins it.

Never prune volumes or networks on this host. Other projects' databases live in
volumes that look dangling whenever their containers are stopped.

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
rsync -az --delete --exclude='.env' --chown=root:root --chmod=Dg-w,Fg-w \
  deploy/cms/ root@62.169.31.146:/root/kelele_cms/
ssh newvps 'cd /root/kelele_cms && docker compose -p kelele-cms up -d --wait'
```

`--chown` and `--chmod` are not decoration. Plain `-a` carries your local user
and group ids across, so the files land owned by whatever uid you happen to
have locally and group-writable by it. On a host shared with thirty other
projects that is worth a few extra characters.

All three services have a healthcheck, so `--wait` returns only once both
Directus instances are actually serving, not merely running. Directus takes
about a minute on a cold start because it applies migrations before it opens
its port, which is why its check allows a 60 second `start_period`.

Check both instances answer afterwards:

```bash
ssh newvps 'curl -s http://127.0.0.1:8055/server/health; echo
curl -s http://127.0.0.1:8057/server/health; echo'
```

Each should print `{"status":"ok"}`.

### If the healthcheck never goes green

`--wait` fails and `docker ps` shows the container as `(unhealthy)`. Read the
logs of that one container:

```bash
ssh newvps 'docker logs --tail 50 kelele-cms-directus-prod'
```

The two usual causes are a wrong database password in `/root/kelele_cms/.env`,
which shows as a connection error on every retry, and a migration that failed
part way. Do not restart the whole project to clear it. Fix the cause and bring
up the one service again.

A connection reset on port 8055 or 8057 while a container is still inside its
`start_period` is normal. The port is published as soon as the container
starts, but nothing is listening behind it until Directus finishes booting.

## Backups

Dump a database out of the running Postgres container. `--clean --if-exists`
matters: it makes the dump able to replace what it lands on, so a restore into
a database that is not perfectly empty still ends up correct.

```bash
ssh newvps 'docker exec kelele-cms-postgres \
  pg_dump -U directus --clean --if-exists directus_prod \
  | gzip > /root/backups/kelele-cms-prod-$(date +%F).sql.gz'
```

Swap `directus_prod` for `directus_staging` to dump the other one.

The dump covers the database only. Directus keeps the file metadata in
Postgres and the file bytes on the uploads volume, so a database dump on its
own is half a backup. Copy the volume too:

```bash
ssh newvps 'set -e
docker volume inspect kelele-cms_kelele_cms_uploads_prod > /dev/null
docker run --rm \
  -v kelele-cms_kelele_cms_uploads_prod:/data:ro -v /root/backups:/out alpine \
  tar czf /out/kelele-cms-uploads-prod-$(date +%F).tar.gz -C /data .'
```

**The `docker volume inspect` line is the point of that snippet.** Give
`docker run` a volume name that does not exist and it does not fail. It creates
an empty volume under that name and mounts it. You then tar an empty directory,
get exit `0`, and a plausible looking archive lands in `/root/backups` holding
nothing at all. Nobody finds out until a restore. `inspect` fails on a name
that does not exist, and `set -e` makes that stop the backup.

Swap `prod` for `staging` in the volume name and the file name for the other
instance. Take the database dump and the volume archive together, on the same
day, and keep them as a pair.

## Restoring

**The database and the uploads volume are restored together or not at all.**
Restore the database alone and every file record in Directus points at a file
that is no longer on disk. The admin looks perfectly healthy and the live site
renders broken images everywhere. Restore the volume alone and files exist that
Directus has no record of, so nothing shows them.

Work on one instance at a time. The steps below say `prod`; for the other
instance read `staging`, port 8057, and `directus-staging` throughout.

### 1. Stop the Directus that uses the database

You cannot drop a database while something holds a connection to it, and
Directus holds a pool. Stopping it is also what stops it writing during the
restore.

```bash
ssh newvps 'cd /root/kelele_cms && docker compose -p kelele-cms stop directus-prod'
```

Stop only this project's container. Never stop a shared service on this host.

### 2. Drop and recreate the database

Issue this from the `postgres` database, because you cannot drop the database
you are connected to. `directus` is a superuser in this container, so it may
drop and create.

```bash
ssh newvps 'docker exec -i kelele-cms-postgres psql -U directus -d postgres \
  -v ON_ERROR_STOP=1 \
  -c "DROP DATABASE IF EXISTS directus_prod;" \
  -c "CREATE DATABASE directus_prod OWNER directus;"'
```

### 3. Restore the database

`-v ON_ERROR_STOP=1` is the important part. Without it `psql` prints its errors,
carries on to the next statement and still exits `0`, so a half restored
database looks like a clean success. That is the worst place in the system to
have a silent failure.

```bash
ssh newvps 'gunzip -c /root/backups/kelele-cms-prod-2026-09-17.sql.gz \
  | docker exec -i kelele-cms-postgres psql -U directus -d directus_prod \
      -v ON_ERROR_STOP=1 --quiet'
echo "restore exit: $?"
```

A non-zero exit means the restore failed. Do not start Directus on it.

### 4. Restore the uploads volume

This replaces the contents of the volume, so it must run while Directus is
stopped. The `inspect` guard matters even more here than in the backup: a
mistyped name would have you empty and refill a brand new volume while the real
one sits untouched, and Directus would then start on an empty uploads
directory.

```bash
ssh newvps 'set -e
docker volume inspect kelele-cms_kelele_cms_uploads_prod > /dev/null
test -s /root/backups/kelele-cms-uploads-prod-2026-09-17.tar.gz
docker run --rm -v /root/backups:/in:ro alpine \
  tar tzf /in/kelele-cms-uploads-prod-2026-09-17.tar.gz > /dev/null
docker run --rm \
  -v kelele-cms_kelele_cms_uploads_prod:/data -v /root/backups:/in alpine \
  sh -c "rm -rf /data/* /data/.[!.]* 2>/dev/null; tar xzf /in/kelele-cms-uploads-prod-2026-09-17.tar.gz -C /data"'
```

`test -s` proves only that the archive is not zero bytes. The command after it
empties the volume before `tar` has read a single byte of the archive, so a
truncated or corrupt one leaves you with nothing at all. Listing the archive
first reads it end to end, and `set -e` stops the restore there, while the
volume is still intact.

### 5. Start Directus again

```bash
ssh newvps 'cd /root/kelele_cms && docker compose -p kelele-cms start directus-prod'
ssh newvps 'curl -s http://127.0.0.1:8055/server/health; echo'
```

Give it up to a minute, then confirm `docker ps` shows it `(healthy)` and open
a few files in the admin to confirm the bytes came back with the records.

## Practise the restore

**A backup counts only once the restore has been practised.** Rehearse it on a
scratch database, never on `directus_prod`.

```bash
ssh newvps 'docker exec kelele-cms-postgres \
  pg_dump -U directus --clean --if-exists directus_staging | gzip > /tmp/rehearsal.sql.gz'
ssh newvps 'docker exec -i kelele-cms-postgres psql -U directus -d postgres -v ON_ERROR_STOP=1 \
  -c "DROP DATABASE IF EXISTS directus_rehearsal;" \
  -c "CREATE DATABASE directus_rehearsal OWNER directus;"'
ssh newvps 'gunzip -c /tmp/rehearsal.sql.gz \
  | docker exec -i kelele-cms-postgres psql -U directus -d directus_rehearsal -v ON_ERROR_STOP=1 --quiet'
```

Compare the table counts:

```bash
ssh newvps 'docker exec kelele-cms-postgres psql -U directus -d directus_staging -tAc \
  "select count(*) from information_schema.tables where table_schema='"'"'public'"'"'"
docker exec kelele-cms-postgres psql -U directus -d directus_rehearsal -tAc \
  "select count(*) from information_schema.tables where table_schema='"'"'public'"'"'"'
```

**A matching table count is not enough on its own.** A restore that created
every table and loaded not one row scores exactly the same, and so does a
database whose content tables were empty to begin with. Compare the row counts
too, every table, side by side:

```bash
ssh newvps 'Q=$(docker exec kelele-cms-postgres psql -U directus -d directus_staging -tAc \
  "select string_agg(format('"'"'select %L as t, count(*) as n from public.%I'"'"', tablename, tablename), '"'"' union all '"'"' order by tablename) from pg_tables where schemaname='"'"'public'"'"'")
docker exec kelele-cms-postgres psql -U directus -d directus_staging -tAc "$Q order by t" > /tmp/rc_live.txt
docker exec kelele-cms-postgres psql -U directus -d directus_rehearsal -tAc "$Q order by t" > /tmp/rc_rehearsal.txt
diff /tmp/rc_live.txt /tmp/rc_rehearsal.txt && echo "row counts match"
rm -f /tmp/rc_live.txt /tmp/rc_rehearsal.txt'
```

Note the plain `docker exec` there, with no `-i`. These commands read nothing
from standard input, and `-i` on one that does not need it is not harmless: it
attaches the container to standard input and swallows whatever is left on it.
Send the whole block to `bash` over a pipe instead of as an ssh argument and
every line after the first `-i` command silently disappears, with an exit code
of zero. Keep `-i` for the two places that genuinely pipe something in, which
are the restore and the `DROP DATABASE` below.

Before signing the rehearsal off, look at the row counts rather than only at
the diff. `posts` reads zero on an empty blog, so on that day the `posts` line
proves nothing and the evidence is whatever else is populated, such as
`faq_entries`, `team_members` and `directus_files`. If every content table is
empty, put one draft row in first and dump again. A draft never reaches the
public site, because the public policy filters on `status` equals `published`.

Then clean up:

```bash
ssh newvps 'docker exec -i kelele-cms-postgres psql -U directus -d postgres -c "DROP DATABASE directus_rehearsal;"
rm -f /tmp/rehearsal.sql.gz'
```

Until somebody has seen the table counts and the row counts match, the backup
is an untested assumption and not a recovery plan.

### The uploads volume, rehearsed the same way

The database is only half the backup, so rehearse the archive too. It goes into
a scratch volume, never over the real one. Run it on the same pair of backups
as the database rehearsal.

```bash
ssh newvps 'set -e
docker volume inspect kelele-cms_kelele_cms_uploads_staging > /dev/null
docker run --rm \
  -v kelele-cms_kelele_cms_uploads_staging:/data:ro -v /root/backups:/out alpine \
  tar czf /out/kelele-cms-uploads-rehearsal.tar.gz -C /data .
docker run --rm -v /root/backups:/in:ro alpine \
  tar tzf /in/kelele-cms-uploads-rehearsal.tar.gz > /dev/null
docker volume create kelele-cms-uploads-rehearsal > /dev/null
docker run --rm \
  -v kelele-cms-uploads-rehearsal:/data -v /root/backups:/in alpine \
  sh -c "rm -rf /data/* /data/.[!.]* 2>/dev/null; tar xzf /in/kelele-cms-uploads-rehearsal.tar.gz -C /data"'
```

Compare the bytes, not the file names, then clean up:

```bash
ssh newvps 'docker run --rm -v kelele-cms_kelele_cms_uploads_staging:/data:ro alpine \
  sh -c "cd /data && sha256sum * | grep -v directus-health-file | sort"
docker run --rm -v kelele-cms-uploads-rehearsal:/data:ro alpine \
  sh -c "cd /data && sha256sum * | grep -v directus-health-file | sort"
docker volume rm kelele-cms-uploads-rehearsal
rm -f /root/backups/kelele-cms-uploads-rehearsal.tar.gz'
```

The two lists must match line for line. `directus-health-file` is left out on
purpose. Directus rewrites it on every health probe, so its checksum differs
between any two reads of the same volume and it is evidence of nothing. Every
other file is a real upload and must come back byte for byte.
