# Directus CMS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Sanity with a self-hosted Directus so editors get a real editor role, keeping preview and publish-to-live behaviour the site has today.

**Architecture:** One Docker project on the shared Contabo host runs Postgres plus two Directus containers, one for staging and one for production, each behind its own nginx vhost. The Next.js site drops `src/sanity/` for a smaller `src/cms/` that reads Directus over plain REST. Rich text stops being Portable Text and becomes HTML that the site sanitises before rendering. A Directus flow calls the existing `/api/revalidate` route with a shared secret instead of a signed Sanity webhook.

**Tech Stack:** Directus 11.17.4, Postgres 17, Docker Compose, nginx, Next.js 16.2.4, React 19.2.4, TypeScript 5, Vitest 4, `sanitize-html`.

**Spec:** `docs/superpowers/specs/2026-09-17-directus-cms-design.md`

## Global Constraints

Every task's requirements implicitly include this section.

**Branch and deploy safety**

- All code work happens on a branch named `cms/directus`, taken from `develop`.
- A push to `develop` deploys staging automatically, and a push to `main` deploys production. Do not push to either until the task that says to.
- Never push to `main` without the change having run on staging first.

**The shared host**

- Server is `62.169.31.146`, ssh alias `newvps`, user `root`.
- It runs more than thirty unrelated sites behind one nginx and one Docker daemon.
- Reload nginx (`nginx -s reload`), never restart it. Run `nginx -t` before every reload: a bad config file takes every site on the host down.
- Never run `docker volume prune`, `docker network prune`, or `docker system prune`. Never remove a volume or a network this plan did not create.
- Never stop, restart or disable a shared service.
- Transfer files with `rsync`, never `scp`.
- Build images on the server, never locally.
- `docker compose up -d --wait` returns before Directus is serving. Directus runs
  under PM2 and its listener appears a few seconds after the container does,
  while it is still running migrations and creating the first administrator. The
  published port is already held by `docker-proxy` during that window, so a
  request is accepted and then reset. Any health check against a
  just-started Directus must retry for about a minute before calling it a
  failure. Found the hard way in Task 1, after a reset was mistaken for a
  network fault and the subnet, the NAT rules and the bridge were all ruled out
  before the real cause was found.

**Secrets**

- Every secret is generated on the server and stored in `pass` under `fikia/kelele-cms/<name>`. Run `pass git push` after adding one.
- Never write a secret into the repo, into a Docker image layer, or into a chat message.
- Never pass a secret as a command line argument, because `ps` shows argv to every process. Use stdin or an environment variable scoped to one command.
- Never echo a secret to check it loaded. Print its length instead.

**Versions and values, exact**

- Directus image: `directus/directus:11.17.4`. The major version is load-bearing. Directus 12 Core cannot express "the public sees published items only", and version 12 needs a licence key while version 11 needs none.
- Postgres image: `postgres:17-alpine`.
- Docker project name: `kelele-cms`. Server directory: `/root/kelele_cms`.
- Docker network subnet: `10.95.0.0/24`. Verified free on 2026-09-17.
- Loopback ports: production Directus `8055`, staging Directus `8057`. Port `8056` belongs to another project's Directus and must not be touched.
- Site ports, already in use: production `8032`, staging `8035`.
- CMS addresses: `https://cms.fikia.app` (production), `https://cms-staging.fikia.app` (staging).
- Site addresses: `https://genius.kelelecollective.org` (production), `https://genius-staging.fikia.app` (staging).
- Directus collection names: `about_page`, `faq_entries`, `team_members`, `posts`.

**Writing rules**

- No em dashes and no en dashes anywhere: not in code, comments, docs, or commit messages. Use a hyphen, a comma, brackets, or a new sentence.
- No Claude, AI or LLM references in commit messages, and no attribution trailers.
- Plain language. One idea per sentence.
- No placeholder text, no TODO comments, and no UI that is wired to nothing.

**Next.js**

- This is Next 16.2.4 and it differs from older versions. Read the relevant guide under `node_modules/next/dist/docs/` before writing Next code.
- Cache Components is off. The applicable caching model is `node_modules/next/dist/docs/01-app/02-guides/caching-without-cache-components.md`.
- Route `params` arrive as a Promise and must be awaited.
- `revalidateTag(tag, profile)` takes a second argument in this version.

**Testing**

- `npm test` runs Vitest. Unit tests cover pure logic only.
- A file that imports `server-only` cannot be unit tested, so pure logic lives in a file that does not import it.
- Before any deploy, run the real build command `npm run build`, never `npx tsc --noEmit`.
- Every "verified" statement must say what was exercised and what was not.

---

## File Structure

**Created**

| Path | Responsibility |
|---|---|
| `deploy/cms/docker-compose.yml` | The three CMS containers. Committed so it is reviewable, deployed separately from the website. |
| `deploy/cms/.env.example` | Names every variable the compose file needs, with no values. |
| `deploy/cms/README.md` | How to deploy, back up and restore the CMS. |
| `deploy/cms/nginx/cms.fikia.app` | Production CMS vhost. |
| `deploy/cms/nginx/cms-staging.fikia.app` | Staging CMS vhost. |
| `deploy/cms/schema/snapshot.yaml` | The Directus content model, exported so it can be rebuilt. |
| `src/cms/require-env.ts` | Fails loudly on a missing environment variable. Moved from `src/sanity/`. |
| `src/cms/env.ts` | Reads the CMS address and the preview token. |
| `src/cms/url.ts` | Builds a Directus REST URL. Pure, unit tested. |
| `src/cms/client.ts` | Performs the HTTP read. Imports `server-only`. |
| `src/cms/fetch.ts` | Chooses published or draft reads, and the build-phase guard. |
| `src/cms/queries.ts` | The five reads the site makes. |
| `src/cms/tags.ts` | Maps a collection to cache tags and paths. |
| `src/cms/sanitize.ts` | Turns editor HTML into HTML the page may render. Pure, unit tested. |
| `src/lib/timing-safe-equal.ts` | Constant time secret comparison. Pure, unit tested. |
| `src/lib/redirect-target.ts` | Same-site redirect guard, shared by two routes. Pure, unit tested. |
| `src/components/content/image-error-guard.tsx` | Hides an image in CMS HTML that fails to load. |
| `src/app/api/preview/enable/route.ts` | Turns draft mode on after checking a shared key. |
| `scripts/migrate-to-directus.mjs` | One off, idempotent content move from Sanity to Directus. |

**Modified**

| Path | Change |
|---|---|
| `src/components/content/rich-text.tsx` | Renders sanitised HTML instead of Portable Text. |
| `src/types/content.ts` | Field names and types follow Directus. |
| `src/components/blog/post-card.tsx` | Cover image URL comes from Directus assets. |
| `src/app/(public)/about/page.tsx` | Reads three Directus collections. |
| `src/app/(public)/blog/page.tsx` | Reads `posts`. |
| `src/app/(public)/blog/[slug]/page.tsx` | Reads one post by slug. |
| `src/app/api/revalidate/route.ts` | Shared secret header instead of a Sanity signature. |
| `src/app/api/draft-mode/disable/route.ts` | Uses the shared redirect guard. |
| `src/app/api/health/route.ts` | Reports the CMS address instead of the Sanity dataset. |
| `next.config.ts` | Directus image host, and a `frame-ancestors` header for preview. |
| `docker-compose.yml` | `NEXT_PUBLIC_CMS_URL` build argument. |
| `.github/workflows/deploy-staging.yml` | Health assertion names the CMS address. |
| `.github/workflows/deploy-production.yml` | Same. |
| `src/proxy.ts` | The `studio` matcher exclusion goes, with `/studio`. |
| `AGENTS.md`, `README.md` | The CMS sections describe Directus. |

**Deleted, in Task 14 only**

`src/sanity/**`, `src/app/studio/**`, `src/app/api/draft-mode/enable/route.ts`, `sanity.config.ts`, `sanity.cli.ts`, `scripts/migrate-content.mjs`, `scripts/seed-content.mjs`, `scripts/seed-content.test.mjs`, and the `next-sanity`, `sanity`, `@sanity/image-url`, `@portabletext/react` dependencies.

---

## Task 1: The Directus stack on the server

**Files:**
- Create: `deploy/cms/docker-compose.yml`
- Create: `deploy/cms/.env.example`
- Create: `deploy/cms/README.md`

**Interfaces:**
- Consumes: nothing.
- Produces: two Directus instances answering `{"status":"ok"}` on `http://127.0.0.1:8055/server/health` and `http://127.0.0.1:8057/server/health`, and the `pass` entries `fikia/kelele-cms/postgres-password`, `fikia/kelele-cms/directus-secret-prod`, `fikia/kelele-cms/directus-secret-staging`, `fikia/kelele-cms/admin-password-prod`, `fikia/kelele-cms/admin-password-staging`.

This task copies a stack that already works on this host. Read `/opt/unison-staging/docker-compose.prod.yml` on the server first: it is `directus/directus:11.17.4` with `postgres:17-alpine`, and it is the template.

- [ ] **Step 1: Confirm the ports and the subnet are still free**

```bash
ssh newvps 'for p in 8055 8057; do echo -n "$p: "; ss -ltn | grep -c ":$p " || true; done
docker network inspect $(docker network ls -q) --format "{{range .IPAM.Config}}{{.Subnet}}{{end}}" | grep -c "^10.95" || echo "10.95.0.0/24 free"'
```

Expected: both ports report `0`, and the subnet reports free. If a port is taken, stop and report it rather than picking another one silently.

- [ ] **Step 2: Write the compose file**

Create `deploy/cms/docker-compose.yml`:

```yaml
# The Kelele CMS. Its own Docker project, separate from the website, on the
# shared Contabo host. Three containers: one Postgres holding two databases,
# one Directus for production and one for staging.
#
# Deploy with the project name spelled out, never a bare `docker compose up`:
#   docker compose -p kelele-cms up -d --wait
# The website's deploy must never touch this project, and this project must
# never touch the website's.
#
# Every credential is `${VAR:?}` rather than a default. A stack that starts
# quietly on a placeholder password is worse than one that refuses to start.
services:
  postgres:
    image: postgres:17-alpine
    container_name: kelele-cms-postgres
    restart: unless-stopped
    environment:
      POSTGRES_DB: directus_prod
      POSTGRES_USER: directus
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?set POSTGRES_PASSWORD}
    volumes:
      - kelele_cms_pgdata:/var/lib/postgresql/data
      # Creates the second database on first boot. Postgres runs everything in
      # this directory once, only when the data volume is empty, so this is a
      # one time bootstrap and not a migration.
      - ./init/create-staging-db.sh:/docker-entrypoint-initdb.d/create-staging-db.sh:ro
    # No published port. Nothing outside this project needs it, and the host
    # already runs several other projects' databases.
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U directus -d directus_prod"]
      interval: 10s
      timeout: 5s
      retries: 10

  directus-prod:
    image: directus/directus:11.17.4
    container_name: kelele-cms-directus-prod
    restart: unless-stopped
    depends_on:
      postgres:
        condition: service_healthy
    environment:
      SECRET: ${DIRECTUS_SECRET_PROD:?set DIRECTUS_SECRET_PROD}
      DB_CLIENT: pg
      DB_HOST: postgres
      DB_PORT: '5432'
      DB_DATABASE: directus_prod
      DB_USER: directus
      DB_PASSWORD: ${POSTGRES_PASSWORD:?set POSTGRES_PASSWORD}
      ADMIN_EMAIL: ${DIRECTUS_ADMIN_EMAIL:?set DIRECTUS_ADMIN_EMAIL}
      ADMIN_PASSWORD: ${DIRECTUS_ADMIN_PASSWORD_PROD:?set DIRECTUS_ADMIN_PASSWORD_PROD}
      PUBLIC_URL: https://cms.fikia.app
      # The site talks to Directus server to server, and the only browser
      # client is the Directus admin on its own address.
      CORS_ENABLED: 'false'
      # Lets the Directus preview pane show the live site inside a frame. The
      # site answers with a matching frame-ancestors header; both sides have
      # to agree or the pane stays blank.
      CONTENT_SECURITY_POLICY_DIRECTIVES__FRAME_SRC: '["https://genius.kelelecollective.org"]'
      ASSETS_TRANSFORM_MAX_CONCURRENT: '4'
    volumes:
      - kelele_cms_uploads_prod:/directus/uploads
    ports:
      # Loopback only. The shared nginx is what puts this on the internet.
      - "127.0.0.1:8055:8055"

  directus-staging:
    image: directus/directus:11.17.4
    container_name: kelele-cms-directus-staging
    restart: unless-stopped
    depends_on:
      postgres:
        condition: service_healthy
    environment:
      SECRET: ${DIRECTUS_SECRET_STAGING:?set DIRECTUS_SECRET_STAGING}
      DB_CLIENT: pg
      DB_HOST: postgres
      DB_PORT: '5432'
      DB_DATABASE: directus_staging
      DB_USER: directus
      DB_PASSWORD: ${POSTGRES_PASSWORD:?set POSTGRES_PASSWORD}
      ADMIN_EMAIL: ${DIRECTUS_ADMIN_EMAIL:?set DIRECTUS_ADMIN_EMAIL}
      ADMIN_PASSWORD: ${DIRECTUS_ADMIN_PASSWORD_STAGING:?set DIRECTUS_ADMIN_PASSWORD_STAGING}
      PUBLIC_URL: https://cms-staging.fikia.app
      CORS_ENABLED: 'false'
      CONTENT_SECURITY_POLICY_DIRECTIVES__FRAME_SRC: '["https://genius-staging.fikia.app"]'
      ASSETS_TRANSFORM_MAX_CONCURRENT: '4'
    volumes:
      # A separate volume on purpose. Sharing one would let a staging edit
      # replace a file the live site is serving.
      - kelele_cms_uploads_staging:/directus/uploads
    ports:
      - "127.0.0.1:8057:8055"

volumes:
  kelele_cms_pgdata:
  kelele_cms_uploads_prod:
  kelele_cms_uploads_staging:

# Docker cannot auto-allocate a network on this host: its default address
# pools are fully subnetted. A network that names its own subnet skips the
# allocator, which is how the website's own compose file already works.
# 10.95.0.0/24 was confirmed unused.
networks:
  default:
    ipam:
      config:
        - subnet: 10.95.0.0/24
```

- [ ] **Step 3: Write the second-database bootstrap script**

Create `deploy/cms/init/create-staging-db.sh`:

```bash
#!/bin/sh
# Postgres runs this once, on first boot, only while the data volume is empty.
# It creates the staging database beside the production one so two Directus
# instances can share a single Postgres container.
set -e
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
  CREATE DATABASE directus_staging OWNER directus;
SQL
```

Make it executable: `chmod +x deploy/cms/init/create-staging-db.sh`.

- [ ] **Step 4: Write the example environment file**

Create `deploy/cms/.env.example`:

```bash
# Copy to .env on the server and fill every value from pass. This file lists
# names only and must never hold a value.
COMPOSE_PROJECT_NAME=kelele-cms

# pass fikia/kelele-cms/postgres-password
POSTGRES_PASSWORD=

# pass fikia/kelele-cms/directus-secret-prod
DIRECTUS_SECRET_PROD=
# pass fikia/kelele-cms/directus-secret-staging
DIRECTUS_SECRET_STAGING=

# The first administrator Directus creates on an empty database.
DIRECTUS_ADMIN_EMAIL=
# pass fikia/kelele-cms/admin-password-prod
DIRECTUS_ADMIN_PASSWORD_PROD=
# pass fikia/kelele-cms/admin-password-staging
DIRECTUS_ADMIN_PASSWORD_STAGING=
```

- [ ] **Step 5: Write the deploy and backup notes**

Create `deploy/cms/README.md` covering, in short sentences: the three containers and their ports; that the compose project is `kelele-cms` and must always be named on the command line; that secrets come from `pass`; how to back up Postgres (`docker exec kelele-cms-postgres pg_dump -U directus <db> | gzip > ...`) and how to restore it; and the rule that a restore must be practised at least once before it counts.

- [ ] **Step 6: Commit**

```bash
git checkout -b cms/directus
git add deploy/cms
git commit -m "Add the Directus CMS compose stack"
```

- [ ] **Step 7: Generate the secrets on the server and store them in pass**

Run each on the server, one at a time. The value is never printed.

```bash
ssh newvps 'openssl rand -hex 32' | pass insert -m fikia/kelele-cms/postgres-password
ssh newvps 'openssl rand -hex 32' | pass insert -m fikia/kelele-cms/directus-secret-prod
ssh newvps 'openssl rand -hex 32' | pass insert -m fikia/kelele-cms/directus-secret-staging
ssh newvps 'openssl rand -base64 24' | pass insert -m fikia/kelele-cms/admin-password-prod
ssh newvps 'openssl rand -base64 24' | pass insert -m fikia/kelele-cms/admin-password-staging
pass git push
```

Confirm each landed by printing its length, never its value:

```bash
for name in postgres-password directus-secret-prod directus-secret-staging admin-password-prod admin-password-staging; do
  echo "$name: $(pass show fikia/kelele-cms/$name | head -1 | tr -d '\n' | wc -c) characters"
done
```

Expected: every line reports a non-zero length.

- [ ] **Step 8: Write the server .env**

Ask the user which email address should own the first Directus administrator account before writing `DIRECTUS_ADMIN_EMAIL`.

Build the file on the server with a heredoc, reading each value from `pass` through stdin so no secret appears in a command line:

```bash
ssh newvps 'mkdir -p /root/kelele_cms'
{
  echo "COMPOSE_PROJECT_NAME=kelele-cms"
  echo "POSTGRES_PASSWORD=$(pass show fikia/kelele-cms/postgres-password | head -1)"
  echo "DIRECTUS_SECRET_PROD=$(pass show fikia/kelele-cms/directus-secret-prod | head -1)"
  echo "DIRECTUS_SECRET_STAGING=$(pass show fikia/kelele-cms/directus-secret-staging | head -1)"
  echo "DIRECTUS_ADMIN_EMAIL=<the address the user gave>"
  echo "DIRECTUS_ADMIN_PASSWORD_PROD=$(pass show fikia/kelele-cms/admin-password-prod | head -1)"
  echo "DIRECTUS_ADMIN_PASSWORD_STAGING=$(pass show fikia/kelele-cms/admin-password-staging | head -1)"
} | ssh newvps 'cat > /root/kelele_cms/.env && chmod 600 /root/kelele_cms/.env && wc -l < /root/kelele_cms/.env'
```

Expected: `7`.

- [ ] **Step 9: Copy the stack up and start it**

```bash
rsync -az --delete --exclude='.env' deploy/cms/ root@62.169.31.146:/root/kelele_cms/
ssh newvps 'cd /root/kelele_cms && docker compose -p kelele-cms up -d --wait'
```

- [ ] **Step 10: Verify both instances answer, and that nothing else changed**

```bash
ssh newvps 'echo "prod:    $(curl -s http://127.0.0.1:8055/server/health)"
echo "staging: $(curl -s http://127.0.0.1:8057/server/health)"
echo "databases: $(docker exec kelele-cms-postgres psql -U directus -lqt | cut -d\| -f1 | grep -c directus_)"
echo "containers: $(docker ps -q | wc -l)"
echo "networks: $(docker network ls -q | wc -l)"'
```

Expected: both health lines read `{"status":"ok"}`, `databases` is `2`, the container count is the previous count plus 3, and the network count is the previous count plus 1. Record both counts before this step so the comparison is real.

- [ ] **Step 11: Commit nothing; report**

Nothing to commit here. Report the two health responses, the container count before and after, and the network count before and after.

---

## Task 2: DNS, nginx and certificates for the two CMS addresses

**Files:**
- Create: `deploy/cms/nginx/cms.fikia.app`
- Create: `deploy/cms/nginx/cms-staging.fikia.app`

**Interfaces:**
- Consumes: the two Directus instances from Task 1 on ports 8055 and 8057.
- Produces: `https://cms.fikia.app` and `https://cms-staging.fikia.app` serving the Directus login over TLS.

The template is the vhost already on the server at `/etc/nginx/sites-available/cms.unison-staging.fikia.app`. Read it first. Note in particular that it carries no HTTP basic auth: Directus's own login is the gate, with nginx rate limiting `/auth/`. A basic auth wall would also block the site's own reads and the publish callback.

- [ ] **Step 1: Create the two A records**

Both names are under `fikia.app`, whose DNS is at Porkbun. The wildcard record points elsewhere, so certbot fails without a specific record.

```bash
PORKBUN_KEY="$(pass show fikia/porkbun/api-key)" \
PORKBUN_SECRET="$(pass show fikia/porkbun/secret-key)" \
  bash -c 'for name in cms cms-staging; do
    curl -s https://api.porkbun.com/api/json/v3/dns/create/fikia.app \
      -H "Content-Type: application/json" --data @- <<JSON
{"apikey":"$PORKBUN_KEY","secretapikey":"$PORKBUN_SECRET","name":"$name","type":"A","content":"62.169.31.146","ttl":"600"}
JSON
    echo
  done'
```

Verify they resolve before going further:

```bash
for name in cms.fikia.app cms-staging.fikia.app; do echo "$name -> $(dig +short "$name")"; done
```

Expected: both print `62.169.31.146`. DNS can take a few minutes. Do not continue until both resolve.

- [ ] **Step 2: Write the production vhost**

Create `deploy/cms/nginx/cms.fikia.app`:

```nginx
# Shared-nginx vhost for the Kelele Directus admin (production).
#
# Install to /etc/nginx/sites-available/, symlink into sites-enabled/, then
# issue a certificate for THIS NAME ONLY:
#   certbot --nginx -d cms.fikia.app
# An A record for cms.fikia.app must exist first: the *.fikia.app wildcard
# points elsewhere and certbot fails without it.
#
# limit_req_zone is an http-level directive and is legal in this file only
# because the host includes sites-enabled at http scope. A zone name another
# project already uses fails `nginx -t`, and a failed reload takes every site
# on this host down, so the name is prefixed `kelele_`.

# The admin login. Five a minute per address, with a small burst so a person
# who mistypes twice is not locked out. An auth endpoint whose rate limit has
# never been seen to refuse anything is not rate limited: after installing,
# post to /auth/login twelve times and watch for the 429.
limit_req_zone $binary_remote_addr zone=kelele_cms_auth:1m rate=5r/m;

server {
    server_name cms.fikia.app;

    # This is an admin, not a website. It must never be indexed, and `always`
    # so the header survives an error response too.
    add_header X-Robots-Tag "noindex, nofollow" always;

    # Editors upload photographs. Directus's own limit is higher than nginx's
    # default 1m, and the failure without this is a 413 that reads like a
    # broken admin.
    client_max_body_size 32m;

    location /auth/ {
        limit_req          zone=kelele_cms_auth burst=3 nodelay;
        # nginx answers a refused request with 503 by default, which reads as
        # an outage and tells the caller nothing about retrying. 429 is what a
        # rate limit means. Without this line the verification below sees 503
        # and the check looks like a failure when the limit is working.
        limit_req_status   429;
        proxy_pass         http://127.0.0.1:8055;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
    }

    location / {
        proxy_pass         http://127.0.0.1:8055;
        proxy_http_version 1.1;
        # The admin is a single-page app and uses websockets for live
        # collaboration; without these two an editor's session drops.
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        # A large photograph over a slow connection takes longer than the 60s
        # default, and the failure is a 504 mid-upload.
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }

    listen 80;
    listen [::]:80;
}
```

- [ ] **Step 3: Write the staging vhost**

Create `deploy/cms/nginx/cms-staging.fikia.app` as a copy of the file above with three changes, and nothing else changed:

- `server_name cms-staging.fikia.app;`
- the zone name becomes `kelele_cms_staging_auth`, used in both the `limit_req_zone` line and the `limit_req` line
- both `proxy_pass` targets become `http://127.0.0.1:8057`

Repeat the whole file rather than writing "same as above": whoever installs it may be reading this task on its own.

- [ ] **Step 4: Commit**

```bash
git add deploy/cms/nginx
git commit -m "Add nginx vhosts for the two CMS addresses"
```

- [ ] **Step 5: Install both vhosts and test the config before reloading**

```bash
rsync -az deploy/cms/nginx/ root@62.169.31.146:/etc/nginx/sites-available/
ssh newvps 'ln -sf /etc/nginx/sites-available/cms.fikia.app /etc/nginx/sites-enabled/cms.fikia.app
ln -sf /etc/nginx/sites-available/cms-staging.fikia.app /etc/nginx/sites-enabled/cms-staging.fikia.app
nginx -t'
```

Expected: `syntax is ok` and `test is successful`. If it fails, remove the two symlinks and stop. Do not reload a config that failed the test.

- [ ] **Step 6: Reload nginx, never restart it**

```bash
ssh newvps 'nginx -s reload && echo reloaded'
```

- [ ] **Step 7: Issue the certificates**

```bash
ssh newvps 'certbot --nginx -d cms.fikia.app --non-interactive --agree-tos -m ewutung@gmail.com'
ssh newvps 'certbot --nginx -d cms-staging.fikia.app --non-interactive --agree-tos -m ewutung@gmail.com'
ssh newvps 'nginx -t && nginx -s reload'
```

- [ ] **Step 8: Verify both addresses serve Directus over TLS, and the rate limit refuses**

```bash
for host in cms.fikia.app cms-staging.fikia.app; do
  echo "$host: $(curl -s -o /dev/null -w '%{http_code}' https://$host/server/health) health, $(curl -s https://$host/server/health)"
done
echo "rate limit:"
for i in $(seq 1 12); do
  curl -s -o /dev/null -w "%{http_code} " -X POST https://cms-staging.fikia.app/auth/login \
    -H 'Content-Type: application/json' --data '{"email":"nobody@example.invalid","password":"wrong"}'
done; echo
```

Expected: both health checks return `200` with `{"status":"ok"}`, and the twelve login attempts end in at least one `429`. A run with no `429` means the rate limit is not engaged and the task is not done.

- [ ] **Step 9: Confirm no other site was disturbed**

```bash
ssh newvps 'ls /etc/nginx/sites-enabled | wc -l; for h in genius.kelelecollective.org unison-staging.fikia.app 3dtavern.io; do echo -n "$h: "; curl -s -o /dev/null -w "%{http_code}\n" https://$h/; done'
```

Expected: the vhost count is the previous count plus 2, and all three sites answer as they did before. Record the previous count before this step.

---

## Task 3: The content model, the roles, and the schema snapshot

**Files:**
- Create: `deploy/cms/schema/snapshot.yaml`
- Create: `deploy/cms/schema/README.md`

**Interfaces:**
- Consumes: the running staging Directus from Task 1.
- Produces: collections `about_page`, `faq_entries`, `team_members`, `posts` with the fields listed below; a `Content editor` role; a `Site preview` user whose static token is stored at `pass fikia/kelele-cms/preview-token-staging` and `pass fikia/kelele-cms/preview-token-prod`.

Build the model in the staging Directus by hand through its admin at `https://cms-staging.fikia.app`, then export it and apply the export to production. Building it twice by hand would let the two drift.

**The exact model**

`about_page`, a singleton:

| Field | Type | Notes |
|---|---|---|
| `heading` | string, required | The large headline. |
| `intro` | WYSIWYG, required | The paragraph under it. |

This collection has no `status` field, on purpose. There is one row, so a draft status would not hide an unpublished edit; it would blank the live About page. An edit to this copy is live when the editor saves. Say so in `deploy/cms/schema/README.md`, because it differs from how Sanity behaved.

`faq_entries`:

| Field | Type | Notes |
|---|---|---|
| `status` | string, default `draft`, choices `draft` and `published` | |
| `question` | string, required | |
| `answer` | WYSIWYG, required | |
| `sort_order` | integer, required | Lower numbers first. |

`team_members`:

| Field | Type | Notes |
|---|---|---|
| `status` | string, default `draft`, choices `draft` and `published` | |
| `name` | string, required | |
| `initials` | string, required, max 3 | Shown in the circle above the name. |
| `role` | string | |
| `sort_order` | integer, required | Lower numbers first. |

`posts`:

| Field | Type | Notes |
|---|---|---|
| `status` | string, default `draft`, choices `draft` and `published` | |
| `title` | string, required | |
| `slug` | string, required, unique | The address, for example `my-first-post`. |
| `excerpt` | text | One or two sentences on the blog index. |
| `cover_image` | file (image) | |
| `cover_image_alt` | string | Describes the image for screen readers and when it fails to load. |
| `body` | WYSIWYG | |
| `published_at` | timestamp | |
| `author_name` | string | |

`cover_image_alt` is a plain field beside the image rather than the file's own description field. An editor filling in a field they can see beside the picture is the path that actually gets used.

- [ ] **Step 1: Sign in to staging Directus and change the bootstrap password**

Open `https://cms-staging.fikia.app`, sign in with `DIRECTUS_ADMIN_EMAIL` and the staging admin password from `pass`, and confirm the Data Studio loads.

- [ ] **Step 2: Create the four collections and their fields**

Build each collection above through Settings, Data Model. Set `about_page` to be a singleton in its collection settings. For each of the other three, set the sort field so the list view opens in display order.

- [ ] **Step 3: Give the public role read access to published items only**

In Settings, Access Policies, open the Public policy and grant:

- `about_page`: read, all items.
- `faq_entries`, `team_members`, `posts`: read, with the item filter `status` equals `published`.
- `directus_files`: read. Without this the `/assets/` address returns 403 and every image on the site is a broken frame.

This filter is the enforcement. The site also asks for published items in its own query, but that is convenience, not the guard.

- [ ] **Step 4: Verify the public cannot read a draft**

Create one `posts` row with status `draft`, title `Draft probe`, slug `draft-probe`. Then, signed out:

```bash
curl -s 'https://cms-staging.fikia.app/items/posts?fields=id,title,status' | head -c 400; echo
curl -s -o /dev/null -w '%{http_code}\n' 'https://cms-staging.fikia.app/items/posts?filter={"slug":{"_eq":"draft-probe"}}'
```

Expected: the first call returns `{"data":[]}` or a list that does not contain `Draft probe`. The second returns 200 with an empty `data` array, not the draft. If the draft appears, the policy filter is wrong and nothing else in this plan is safe to build on.

- [ ] **Step 5: Create the Content editor role and prove its limits**

Create a role `Content editor` with create, read and update on the four content collections and `directus_files`, and nothing else. It must not have delete on collections, and no access to Settings, users, roles or policies.

Create a test user in that role, sign in as them in a private window, and check by hand:

- They can edit the About heading and save.
- They cannot reach Settings.
- They cannot delete a collection.
- They cannot create or edit a user.

Write down which of these four you actually performed. This is the point of the whole move, so it is checked rather than assumed.

- [ ] **Step 6: Create the site preview user and store its token**

Create a user `Site preview` in a role that can read all items in the four collections regardless of status, and nothing else. Generate its static token on the user page, then store it without it passing through a command line argument:

```bash
pass insert fikia/kelele-cms/preview-token-staging   # paste at the prompt
pass git push
echo "stored: $(pass show fikia/kelele-cms/preview-token-staging | head -1 | wc -c) characters"
```

Confirm the token reads drafts:

```bash
curl -s -H "Authorization: Bearer $(pass show fikia/kelele-cms/preview-token-staging | head -1)" \
  'https://cms-staging.fikia.app/items/posts?fields=title,status&filter={"slug":{"_eq":"draft-probe"}}'
```

Expected: the draft probe is returned. Compare with Step 4, where the same request without the token returned nothing.

- [ ] **Step 7: Export the schema and commit it**

The snapshot is written inside the container, copied out to the host, then
pulled down. The temporary copies are removed at both ends so a schema file
does not sit in an uploads volume the public can read.

```bash
ssh newvps 'docker exec kelele-cms-directus-staging npx directus schema snapshot --yes /tmp/snapshot.yaml
docker cp kelele-cms-directus-staging:/tmp/snapshot.yaml /root/kelele_cms/snapshot.yaml
docker exec kelele-cms-directus-staging rm /tmp/snapshot.yaml'

mkdir -p deploy/cms/schema
rsync -az root@62.169.31.146:/root/kelele_cms/snapshot.yaml deploy/cms/schema/snapshot.yaml
ssh newvps 'rm /root/kelele_cms/snapshot.yaml'

echo "snapshot lines: $(wc -l < deploy/cms/schema/snapshot.yaml)"
```

Expected: a non-zero line count naming the four collections. Confirm with
`grep -c 'about_page\|faq_entries\|team_members\|posts' deploy/cms/schema/snapshot.yaml`.

Write `deploy/cms/schema/README.md` explaining: what the snapshot is, that it is applied with `npx directus schema apply --yes <file>`, that the model is built in staging and applied to production so the two cannot drift, and the note from the model section about `about_page` having no draft state.

- [ ] **Step 8: Apply the same schema to production**

```bash
rsync -az deploy/cms/schema/snapshot.yaml root@62.169.31.146:/root/kelele_cms/snapshot.yaml
ssh newvps 'docker cp /root/kelele_cms/snapshot.yaml kelele-cms-directus-prod:/tmp/snapshot.yaml
docker exec kelele-cms-directus-prod npx directus schema apply --yes /tmp/snapshot.yaml
docker exec kelele-cms-directus-prod rm /tmp/snapshot.yaml
rm /root/kelele_cms/snapshot.yaml'
```

Confirm production now has the four collections:

```bash
ssh newvps 'curl -s http://127.0.0.1:8055/server/health'
```

Expected: `{"status":"ok"}`. Then sign in to `https://cms.fikia.app` and confirm
the four collections appear in the Data Studio.

Then repeat Steps 3, 5 and 6 against production Directus, because roles, policies and users are data rather than schema and the snapshot does not carry them. Store the production preview token at `pass fikia/kelele-cms/preview-token-prod`.

- [ ] **Step 9: Delete the draft probe and commit**

Delete the `draft-probe` post from staging.

```bash
git add deploy/cms/schema
git commit -m "Add the Directus schema snapshot and how to apply it"
```

---

## Task 4: The CMS URL builder

**Files:**
- Create: `src/cms/url.ts`
- Test: `src/cms/url.test.ts`
- Create: `src/cms/require-env.ts` (moved from `src/sanity/require-env.ts`)
- Test: `src/cms/require-env.test.ts` (moved from `src/sanity/require-env.test.ts`)
- Create: `src/cms/env.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `type CmsQuery = { collection: string; fields: string[]; filter?: Record<string, unknown>; sort?: string[]; limit?: number }`
  - `buildItemsUrl(base: string, query: CmsQuery): string`
  - `mergeFilter(a: Record<string, unknown> | undefined, b: Record<string, unknown>): Record<string, unknown>`
  - `required(name: string, value: string | undefined): string`
  - `cmsUrl: string`, `getPreviewToken(): string`, `assetUrl(fileId: string): string`

This file holds no `server-only` import, so it can be unit tested. The fetching lives in Task 5.

- [ ] **Step 1: Write the failing test**

Create `src/cms/url.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { buildItemsUrl, mergeFilter } from "./url";

const BASE = "https://cms.example.test";

describe("buildItemsUrl", () => {
  it("puts the collection in the path and the fields in a comma list", () => {
    const url = new URL(buildItemsUrl(BASE, { collection: "posts", fields: ["id", "title"] }));
    expect(url.pathname).toBe("/items/posts");
    expect(url.searchParams.get("fields")).toBe("id,title");
  });

  it("sends the filter as JSON, which Directus accepts and is far easier to read than bracket syntax", () => {
    const url = new URL(
      buildItemsUrl(BASE, {
        collection: "posts",
        fields: ["id"],
        filter: { slug: { _eq: "hello-world" } },
      }),
    );
    expect(url.searchParams.get("filter")).toBe('{"slug":{"_eq":"hello-world"}}');
  });

  it("joins sort fields with a comma and keeps the leading minus that means descending", () => {
    const url = new URL(
      buildItemsUrl(BASE, { collection: "posts", fields: ["id"], sort: ["-published_at"] }),
    );
    expect(url.searchParams.get("sort")).toBe("-published_at");
  });

  it("omits filter, sort and limit entirely when they are not given", () => {
    const url = new URL(buildItemsUrl(BASE, { collection: "team_members", fields: ["id"] }));
    expect(url.searchParams.has("filter")).toBe(false);
    expect(url.searchParams.has("sort")).toBe(false);
    expect(url.searchParams.has("limit")).toBe(false);
  });

  it("sends limit 0 rather than dropping it, because 0 is a real limit and not an absent one", () => {
    const url = new URL(buildItemsUrl(BASE, { collection: "posts", fields: ["id"], limit: 0 }));
    expect(url.searchParams.get("limit")).toBe("0");
  });

  it("keeps a base address that already has a path, instead of replacing it", () => {
    const url = buildItemsUrl("https://cms.example.test/directus", {
      collection: "posts",
      fields: ["id"],
    });
    expect(url).toContain("/directus/items/posts");
  });
});

describe("mergeFilter", () => {
  it("returns the second filter when there is no first one", () => {
    expect(mergeFilter(undefined, { status: { _eq: "published" } })).toEqual({
      status: { _eq: "published" },
    });
  });

  it("combines two filters with _and so neither is dropped", () => {
    expect(mergeFilter({ slug: { _eq: "a" } }, { status: { _eq: "published" } })).toEqual({
      _and: [{ slug: { _eq: "a" } }, { status: { _eq: "published" } }],
    });
  });
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `npx vitest run src/cms/url.test.ts`
Expected: FAIL, cannot find module `./url`.

- [ ] **Step 3: Write the implementation**

Create `src/cms/url.ts`:

```ts
// Directus reads are plain REST, so the site builds the URL itself rather than
// pulling in the Directus SDK. Four collections and five reads do not need a
// client library, and a query string is easier to read in a log than an SDK
// call is.
export type CmsQuery = {
  collection: string;
  fields: string[];
  filter?: Record<string, unknown>;
  sort?: string[];
  limit?: number;
};

// Directus accepts a filter either as bracketed parameters or as one JSON
// value. JSON is used here because it survives nesting without any flattening
// code of our own, and because what goes on the wire is then the same shape as
// what the caller wrote.
export function buildItemsUrl(base: string, query: CmsQuery): string {
  // The trailing slash matters. Without it, a base address that carries a path
  // has its last segment replaced instead of appended to.
  const url = new URL(`items/${query.collection}`, base.endsWith("/") ? base : `${base}/`);
  url.searchParams.set("fields", query.fields.join(","));
  if (query.filter) url.searchParams.set("filter", JSON.stringify(query.filter));
  if (query.sort) url.searchParams.set("sort", query.sort.join(","));
  // Compared against undefined, not for truthiness: limit 0 is a real limit.
  if (query.limit !== undefined) url.searchParams.set("limit", String(query.limit));
  return url.toString();
}

export function mergeFilter(
  a: Record<string, unknown> | undefined,
  b: Record<string, unknown>,
): Record<string, unknown> {
  if (!a) return b;
  return { _and: [a, b] };
}
```

- [ ] **Step 4: Run the tests and make sure they pass**

Run: `npx vitest run src/cms/url.test.ts`
Expected: PASS, 8 tests.

- [ ] **Step 5: Move the environment guard and add the environment file**

```bash
git mv src/sanity/require-env.ts src/cms/require-env.ts
git mv src/sanity/require-env.test.ts src/cms/require-env.test.ts
```

Change the import inside the test from `"./require-env"` if needed, and leave the implementation as it is.

Create `src/cms/env.ts`:

```ts
import { required } from "./require-env";

// NEXT_PUBLIC_* values are inlined by Next at build time, which only works for
// literal property accesses. Never assemble one of these names from a variable.
//
// The site and the CMS are separate Docker projects, so there is no internal
// compose hostname that resolves from here. Server side reads and browser side
// image addresses both use this one public address.
export const cmsUrl = required("NEXT_PUBLIC_CMS_URL", process.env.NEXT_PUBLIC_CMS_URL);

// Runtime only, and absent at build time by design, so it is never `required`
// here. Read it through a function rather than at module scope so nothing can
// capture an empty value during the build. The callers check for it and fail
// loudly.
export function getPreviewToken(): string {
  return process.env.CMS_PREVIEW_TOKEN ?? "";
}

// The address of a file in Directus. Directus serves every uploaded file from
// /assets/<id>, and an id that does not exist answers 403 rather than 404.
export function assetUrl(fileId: string): string {
  return new URL(`assets/${fileId}`, cmsUrl.endsWith("/") ? cmsUrl : `${cmsUrl}/`).toString();
}
```

- [ ] **Step 6: Run the whole suite**

Run: `npm test`
Expected: PASS. The moved `require-env` tests and the new URL tests all run, and the existing Sanity tag tests still pass because nothing has been deleted yet.

- [ ] **Step 7: Commit**

```bash
git add src/cms src/sanity
git commit -m "Add the Directus URL builder and environment helpers"
```

---

## Task 5: The cache tag and path map

**Files:**
- Create: `src/cms/tags.ts`
- Test: `src/cms/tags.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `TAG_POSTS`, `TAG_ABOUT`, `tagsForCollection(collection: string): string[]`, `type RevalidatePathTarget = { path: string; type?: "page" | "layout" }`, `pathsForCollection(collection: string): RevalidatePathTarget[]`.

This is the Sanity version with document types swapped for Directus collection names. The reasoning in the old file still holds and is carried across.

- [ ] **Step 1: Write the failing test**

Create `src/cms/tags.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { TAG_ABOUT, TAG_POSTS, pathsForCollection, tagsForCollection } from "./tags";

describe("tagsForCollection", () => {
  it("maps posts to the posts tag", () => {
    expect(tagsForCollection("posts")).toEqual(["cms:posts"]);
  });

  it("maps every collection the about page reads to the about tag", () => {
    expect(tagsForCollection("about_page")).toEqual(["cms:about"]);
    expect(tagsForCollection("faq_entries")).toEqual(["cms:about"]);
    expect(tagsForCollection("team_members")).toEqual(["cms:about"]);
  });

  it("returns no tags for a collection it does not know", () => {
    expect(tagsForCollection("something_new")).toEqual([]);
  });

  // Asserting against the imported constant would only prove the switch
  // returns whatever the constant holds. The literal has to appear on the
  // assertion side somewhere, and this is the one place it does.
  it("exports the tag strings the rest of the site expects", () => {
    expect(TAG_POSTS).toBe("cms:posts");
    expect(TAG_ABOUT).toBe("cms:about");
  });
});

describe("pathsForCollection", () => {
  it("maps posts to the blog index and the dynamic post route", () => {
    expect(pathsForCollection("posts")).toEqual([
      { path: "/blog" },
      { path: "/blog/[slug]", type: "page" },
    ]);
  });

  it("maps every collection the about page reads to the about path", () => {
    expect(pathsForCollection("about_page")).toEqual([{ path: "/about" }]);
    expect(pathsForCollection("faq_entries")).toEqual([{ path: "/about" }]);
    expect(pathsForCollection("team_members")).toEqual([{ path: "/about" }]);
  });

  it("returns no paths for a collection it does not know", () => {
    expect(pathsForCollection("something_new")).toEqual([]);
  });

  it("stays in sync with tagsForCollection: every mapped collection has both", () => {
    for (const collection of ["posts", "about_page", "faq_entries", "team_members"]) {
      expect(tagsForCollection(collection).length).toBeGreaterThan(0);
      expect(pathsForCollection(collection).length).toBeGreaterThan(0);
    }
  });
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `npx vitest run src/cms/tags.test.ts`
Expected: FAIL, cannot find module `./tags`.

- [ ] **Step 3: Write the implementation**

Create `src/cms/tags.ts`:

```ts
// One tag per page's worth of content, not one per collection. The About page
// reads three collections, so a change to any of them invalidates it.
export const TAG_POSTS = "cms:posts";
export const TAG_ABOUT = "cms:about";

// Any new collection must be added here. A collection that falls through
// returns no tags, and /api/revalidate logs an error rather than reporting
// success for a publish that changed nothing.
export function tagsForCollection(collection: string): string[] {
  switch (collection) {
    case "posts":
      return [TAG_POSTS];
    case "about_page":
    case "faq_entries":
    case "team_members":
      return [TAG_ABOUT];
    default:
      return [];
  }
}

// revalidatePath targets a route directly, rather than going through the fetch
// tag Next attaches to that route's cache entry. It is the primitive the docs
// recommend for a webhook that needs a prerendered page to update, so every
// collection below is revalidated by both its tag and its path. `/blog/[slug]`
// is a dynamic route: the callback body carries no slug, so every post publish
// revalidates the pattern, which the "page" type applies to every matching
// path rather than the one that changed.
export type RevalidatePathTarget = {
  path: string;
  type?: "page" | "layout";
};

// Kept in sync with tagsForCollection above: same collections, same one place
// to add a new one.
export function pathsForCollection(collection: string): RevalidatePathTarget[] {
  switch (collection) {
    case "posts":
      return [{ path: "/blog" }, { path: "/blog/[slug]", type: "page" }];
    case "about_page":
    case "faq_entries":
    case "team_members":
      return [{ path: "/about" }];
    default:
      return [];
  }
}
```

- [ ] **Step 4: Run the tests and make sure they pass**

Run: `npx vitest run src/cms/tags.test.ts`
Expected: PASS, 8 tests.

- [ ] **Step 5: Commit**

```bash
git add src/cms/tags.ts src/cms/tags.test.ts
git commit -m "Map Directus collections to cache tags and paths"
```

---

## Task 6: The reads

**Files:**
- Create: `src/cms/client.ts`
- Create: `src/cms/fetch.ts`
- Create: `src/cms/queries.ts`
- Modify: `src/types/content.ts`

**Interfaces:**
- Consumes: `buildItemsUrl`, `mergeFilter`, `CmsQuery` from `src/cms/url.ts`; `cmsUrl`, `getPreviewToken` from `src/cms/env.ts`.
- Produces:
  - `cmsFetch<T>({ query, tags }: { query: CmsQuery; tags: string[] }): Promise<T>`
  - `isProductionBuildPhase(): boolean`
  - `ABOUT_PAGE_QUERY`, `FAQ_QUERY`, `TEAM_QUERY`, `POSTS_QUERY`, `postQuery(slug: string)`
  - types `AboutPage`, `FaqEntry`, `TeamMember`, `PostListItem`, `Post`

These files import `server-only`, so they carry no unit tests. Everything in them that can be tested in isolation already lives in Task 4.

- [ ] **Step 1: Write the HTTP client**

Create `src/cms/client.ts`:

```ts
import "server-only";
import { buildItemsUrl, type CmsQuery } from "./url";

// Directus wraps every response in a `data` property. A singleton returns an
// object there and a normal collection returns an array.
type DirectusResponse<T> = { data: T };

export async function readItems<T>({
  base,
  query,
  token,
  tags,
}: {
  base: string;
  query: CmsQuery;
  token: string;
  tags: string[];
}): Promise<T> {
  const url = buildItemsUrl(base, query);

  const response = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    // The three content routes all render per request, so the fetch must not
    // cache and undo that. Tags stay attached in case a route is ever made
    // cacheable again.
    cache: "no-store",
    next: { tags },
  });

  if (!response.ok) {
    // The status alone supports a dozen theories. The body usually names the
    // cause in one line, so a slice of it goes into the message.
    const body = (await response.text().catch(() => "")).slice(0, 300);
    throw new Error(
      `CMS read of "${query.collection}" failed: ${response.status} ${response.statusText} ${body}`,
    );
  }

  const parsed = (await response.json()) as DirectusResponse<T>;
  return parsed.data;
}
```

- [ ] **Step 2: Write the published and draft branch**

Create `src/cms/fetch.ts`:

```ts
import "server-only";
import { draftMode } from "next/headers";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { readItems } from "./client";
import { cmsUrl, getPreviewToken } from "./env";
import { mergeFilter, type CmsQuery } from "./url";

// A page that catches a read failure and falls back to an empty state must NOT
// do that during the build's initial static generation: there is no previously
// generated page yet, so the fallback gets written to disk as the page and,
// under the caching model this project uses (no Cache Components), survives
// every redeploy that does not change source. Once the build has produced a
// good page, Next's own handling takes over: an error while revalidating an
// already-built page keeps serving the last good copy and retries on the next
// request, so callers only need this check around the catch.
//
// This guard is dormant insurance today, because all three content routes are
// dynamic and none of them renders at build time. Do not delete it. It
// protects the moment any of these routes goes back to being prerendered.
export function isProductionBuildPhase(): boolean {
  return process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD;
}

// The site shows only published items to the public. This is stated in one
// place so no individual query can forget it. It is not the enforcement: the
// Directus public policy filters unpublished items out before a request
// without a token ever sees them. This is the second lock on the same door.
const PUBLISHED_ONLY = { status: { _eq: "published" } };

// about_page has no status field, so the published filter must not be applied
// to it. See deploy/cms/schema/README.md: it is a singleton, one row, and a
// draft status there would blank the live page rather than hide an edit.
const COLLECTIONS_WITHOUT_STATUS = new Set(["about_page"]);

export async function cmsFetch<T>({
  query,
  tags,
}: {
  query: CmsQuery;
  tags: string[];
}): Promise<T> {
  const { isEnabled } = await draftMode();

  if (isEnabled) {
    const token = getPreviewToken();
    if (!token) {
      // Loud on purpose. Silently falling back to published content would show
      // an editor the live page and let them believe they were previewing.
      throw new Error(
        "Draft mode is on but CMS_PREVIEW_TOKEN is not set, so drafts cannot be read.",
      );
    }
    return readItems<T>({ base: cmsUrl, query, token, tags });
  }

  const filter = COLLECTIONS_WITHOUT_STATUS.has(query.collection)
    ? query.filter
    : mergeFilter(query.filter, PUBLISHED_ONLY);

  return readItems<T>({ base: cmsUrl, query: { ...query, filter }, token: "", tags });
}
```

- [ ] **Step 3: Write the queries**

Create `src/cms/queries.ts`:

```ts
import type { CmsQuery } from "./url";

// Sanity answered the About page in one query across three document types.
// Directus reads one collection per request, so the About page makes three
// requests instead and runs them together. They go to our own server rather
// than a metered API, so the extra two cost nothing that matters.
export const ABOUT_PAGE_QUERY: CmsQuery = {
  collection: "about_page",
  fields: ["heading", "intro"],
};

export const FAQ_QUERY: CmsQuery = {
  collection: "faq_entries",
  fields: ["id", "question", "answer"],
  sort: ["sort_order"],
};

export const TEAM_QUERY: CmsQuery = {
  collection: "team_members",
  fields: ["id", "name", "initials", "role"],
  sort: ["sort_order"],
};

const POST_LIST_FIELDS = [
  "id",
  "title",
  "slug",
  "excerpt",
  "published_at",
  "author_name",
  "cover_image",
  "cover_image_alt",
];

// A leading minus means descending, so the newest post comes first.
export const POSTS_QUERY: CmsQuery = {
  collection: "posts",
  fields: POST_LIST_FIELDS,
  sort: ["-published_at"],
};

export function postQuery(slug: string): CmsQuery {
  return {
    collection: "posts",
    fields: [...POST_LIST_FIELDS, "body"],
    filter: { slug: { _eq: slug } },
    limit: 1,
  };
}
```

- [ ] **Step 4: Replace the content types**

Replace the whole of `src/types/content.ts` with:

```ts
// Field names follow Directus, which uses snake_case, rather than being
// renamed on the way in. One spelling from the database to the page means
// there is no mapping layer to fall out of step.

export interface AboutPage {
  heading: string | null;
  // WYSIWYG fields arrive as HTML and are sanitised at render, never here.
  intro: string | null;
}

export interface FaqEntry {
  id: string;
  question: string;
  answer: string;
}

export interface TeamMember {
  id: string;
  name: string;
  initials: string;
  role?: string | null;
}

export interface PostListItem {
  id: string;
  title: string;
  slug: string;
  excerpt?: string | null;
  published_at?: string | null;
  author_name?: string | null;
  // The id of a file in Directus, not a URL. assetUrl() in src/cms/env.ts
  // turns it into one.
  cover_image?: string | null;
  cover_image_alt?: string | null;
}

export interface Post extends PostListItem {
  body?: string | null;
}

// What the About page needs, gathered from its three reads.
export interface AboutContent {
  page: AboutPage | null;
  faqs: FaqEntry[];
  team: TeamMember[];
}
```

- [ ] **Step 5: Check it compiles**

Run: `npx tsc --noEmit -p tsconfig.json`
Expected: errors ONLY in the files that still read the old Sanity shapes (`src/app/(public)/about/page.tsx`, `src/app/(public)/blog/page.tsx`, `src/app/(public)/blog/[slug]/page.tsx`, `src/components/blog/post-card.tsx`, `src/components/content/rich-text.tsx`). Those are fixed in Tasks 7 and 8. Any error in `src/cms/**` is this task's to fix now.

This is a mid-task check, not a pre-deploy check. The real build command is what runs before any deploy.

- [ ] **Step 6: Commit**

```bash
git add src/cms src/types/content.ts
git commit -m "Read content from Directus"
```

---

## Task 7: Rich text as sanitised HTML

**Files:**
- Create: `src/cms/sanitize.ts`
- Test: `src/cms/sanitize.test.ts`
- Create: `src/components/content/image-error-guard.tsx`
- Modify: `src/components/content/rich-text.tsx`

**Interfaces:**
- Consumes: nothing.
- Produces: `sanitizeRichText(html: string | null | undefined): string`, `<RichText value={string | null | undefined} />`, `<ImageErrorGuard>{children}</ImageErrorGuard>`.

Sanity stored rich text as Portable Text, a structured format rendered by a component map. Directus stores HTML from its editor. The styling therefore moves from per-block components to descendant selectors on one wrapper, and the classes are carried across exactly so the pages look the same.

- [ ] **Step 1: Add the sanitiser**

```bash
npm install sanitize-html
npm install --save-dev @types/sanitize-html
```

- [ ] **Step 2: Write the failing test**

Create `src/cms/sanitize.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { sanitizeRichText } from "./sanitize";

describe("sanitizeRichText", () => {
  it("returns an empty string for null, undefined and empty input", () => {
    expect(sanitizeRichText(null)).toBe("");
    expect(sanitizeRichText(undefined)).toBe("");
    expect(sanitizeRichText("")).toBe("");
  });

  it("keeps the formatting the editor is allowed to produce", () => {
    const html = "<p>Hello <strong>there</strong> and <em>welcome</em></p>";
    expect(sanitizeRichText(html)).toBe(html);
  });

  it("removes a script tag and its contents entirely", () => {
    const out = sanitizeRichText('<p>ok</p><script>alert("x")</script>');
    expect(out).toBe("<p>ok</p>");
    expect(out).not.toContain("alert");
  });

  it("removes an inline event handler while keeping the element", () => {
    const out = sanitizeRichText('<p onclick="steal()">text</p>');
    expect(out).toBe("<p>text</p>");
  });

  it("drops a javascript: link but keeps its text", () => {
    const out = sanitizeRichText('<a href="javascript:alert(1)">click</a>');
    expect(out).not.toContain("javascript:");
    expect(out).toContain("click");
  });

  it("opens an external link in a new tab, with rel set so the new tab cannot reach back", () => {
    const out = sanitizeRichText('<a href="https://example.com">out</a>');
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
  });

  it("leaves an internal link as a plain link, with no target", () => {
    const out = sanitizeRichText('<a href="/apply">apply</a>');
    expect(out).toContain('href="/apply"');
    expect(out).not.toContain("target");
  });

  it("does not let an editor set their own target on an internal link", () => {
    const out = sanitizeRichText('<a href="/apply" target="_blank">apply</a>');
    expect(out).not.toContain("target");
  });

  it("keeps an image and makes it lazy, because body images are below the fold", () => {
    const out = sanitizeRichText('<img src="https://cms.example.test/assets/abc" alt="a horse">');
    expect(out).toContain('src="https://cms.example.test/assets/abc"');
    expect(out).toContain('alt="a horse"');
    expect(out).toContain('loading="lazy"');
  });

  it("treats a protocol-relative link as external, because a browser resolves it to another site", () => {
    const out = sanitizeRichText('<a href="//evil.example">out</a>');
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
  });

  it("leaves an anchor with no href inert rather than linking to the current page", () => {
    const out = sanitizeRichText("<a>unfinished link</a>");
    expect(out).not.toContain("href");
    expect(out).toContain("unfinished link");
  });

  it("keeps a mailto link in the same tab, so no empty tab is left behind", () => {
    const out = sanitizeRichText('<a href="mailto:hello@example.com">mail us</a>');
    expect(out).toContain('href="mailto:hello@example.com"');
    expect(out).not.toContain("target");
  });

  it("keeps a tel link in the same tab", () => {
    const out = sanitizeRichText('<a href="tel:+256700000000">call us</a>');
    expect(out).not.toContain("target");
  });

  it("removes an iframe, which the editor has no reason to produce", () => {
    expect(sanitizeRichText('<iframe src="https://evil.test"></iframe>')).toBe("");
  });

  it("unwraps a tag it does not allow but keeps the words inside it", () => {
    expect(sanitizeRichText("<section><p>kept</p></section>")).toBe("<p>kept</p>");
  });
});
```

- [ ] **Step 3: Run it to make sure it fails**

Run: `npx vitest run src/cms/sanitize.test.ts`
Expected: FAIL, cannot find module `./sanitize`.

- [ ] **Step 4: Write the implementation**

Create `src/cms/sanitize.ts`:

```ts
import sanitizeHtml from "sanitize-html";

// This is the only place CMS HTML becomes trusted enough to render, so the
// lists below say what a page is ALLOWED to contain rather than what to strip.
// A list of things to strip is always missing the next one.
//
// Directus stores whatever its editor produced, and an editor pasting from a
// word processor carries markup nobody intended. Everything outside these
// lists is dropped, and the words inside a dropped tag are kept.
const ALLOWED_TAGS = [
  "p",
  "h2",
  "h3",
  "blockquote",
  "ul",
  "ol",
  "li",
  "strong",
  "em",
  "a",
  "img",
  "br",
];

export function sanitizeRichText(html: string | null | undefined): string {
  if (!html) return "";

  return sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt", "width", "height", "loading"],
    },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    // An image loaded over a scheme we do not control is not worth the risk,
    // and every image the editor inserts comes from Directus over https.
    allowedSchemesByTag: { img: ["http", "https"] },
    transformTags: {
      a: (tagName, attribs) => {
        const href = attribs.href ?? "";

        // No href at all means the editor inserted a link and never set a
        // target. An empty href resolves to the current page, so that would be
        // a working link to nowhere. An anchor with no attributes is inert and
        // keeps the words.
        if (!href) {
          const none: sanitizeHtml.Attributes = {};
          return { tagName: "a", attribs: none };
        }

        // A protocol-relative href like //evil.example is another site as far
        // as a browser is concerned, so "starts with http" is the wrong test.
        // An internal path starts with a single slash and no more.
        const internalPath = href.startsWith("/") && !href.startsWith("//");
        // mailto: and tel: hand off to another application. Opening a tab for
        // them leaves an empty one behind.
        const handsOff = /^(mailto|tel):/i.test(href);

        // Annotated rather than inferred. Inference widens the branches into
        // a union whose shorter branch carries `target?: undefined`, and that
        // does not satisfy the library's Attributes index signature. The unit
        // tests cannot catch this, because vitest does not type check.
        //
        // The attributes are rebuilt rather than spread over. An editor who
        // set target on an internal link would otherwise keep it, and the
        // rule "internal links stay in this tab" would hold only sometimes.
        const next: sanitizeHtml.Attributes =
          internalPath || handsOff
            ? { href }
            : { href, target: "_blank", rel: "noopener noreferrer" };

        return { tagName: "a", attribs: next };
      },
      img: (tagName, attribs) => ({
        tagName: "img",
        attribs: { ...attribs, loading: "lazy" },
      }),
    },
  });
}
```

- [ ] **Step 5: Run the tests and make sure they pass**

Run: `npx vitest run src/cms/sanitize.test.ts`
Expected: PASS, 15 tests.

- [ ] **Step 6: Write the image error guard**

Create `src/components/content/image-error-guard.tsx`:

```tsx
"use client";

import { useEffect, useRef } from "react";

// An <img> inside CMS HTML cannot carry its own error handler: the markup
// comes from the editor and the sanitiser strips inline event attributes,
// which it should. Without a handler, a file deleted in the CMS leaves a
// broken frame on the page.
//
// Image load failures do not bubble, so this listens in the capture phase on
// the wrapper instead of on each image.
export function ImageErrorGuard({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const onError = (event: Event) => {
      const target = event.target;
      if (target instanceof HTMLImageElement) {
        target.style.display = "none";
        console.error(`[rich-text] image failed to load and was hidden: ${target.src}`);
      }
    };

    node.addEventListener("error", onError, true);
    return () => node.removeEventListener("error", onError, true);
  }, []);

  return <div ref={ref}>{children}</div>;
}
```

- [ ] **Step 7: Rewrite the rich text component**

Replace the whole of `src/components/content/rich-text.tsx` with:

```tsx
import { sanitizeRichText } from "@/cms/sanitize";
import { ImageErrorGuard } from "./image-error-guard";

// These classes reproduce exactly what the Portable Text renderer used to
// apply per block type. Directus gives one blob of HTML instead of a list of
// typed blocks, so the styling moves from a component map to descendant
// selectors on this wrapper.
//
// Paragraphs still set no colour and no size. Both callers wrap this in a
// container that already sets them (the About intro and the FAQ accordion
// panel use different sizes), so inheriting keeps one renderer for both.
const RICH_TEXT_CLASS = [
  "[&_p]:leading-relaxed [&_p:not(:first-child)]:mt-4",
  "[&_h2]:mt-10 [&_h2]:font-heading [&_h2]:font-bold [&_h2]:text-2xl [&_h2]:text-kelele-dark",
  "[&_h3]:mt-8 [&_h3]:font-heading [&_h3]:font-semibold [&_h3]:text-xl [&_h3]:text-kelele-dark",
  "[&_blockquote]:mt-4 [&_blockquote]:border-l-2 [&_blockquote]:border-kelele-pink [&_blockquote]:pl-4 [&_blockquote]:italic",
  "[&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-6",
  "[&_ol]:mt-4 [&_ol]:list-decimal [&_ol]:pl-6",
  "[&_li]:mt-1 [&_li]:leading-relaxed",
  "[&_a]:text-kelele-pink [&_a]:font-medium [&_a:hover]:underline",
  "[&_img]:mt-6 [&_img]:h-auto [&_img]:w-full [&_img]:rounded-2xl",
].join(" ");

// An internal link here is a plain anchor, so following one is a full page
// load rather than a client side transition. That is a real change from the
// Portable Text renderer, which used next/link. On a content page it is not
// worth parsing the HTML back into React elements to avoid.
export function RichText({ value }: { value: string | null | undefined }) {
  const html = sanitizeRichText(value);
  if (!html) return null;

  return (
    <ImageErrorGuard>
      <div className={RICH_TEXT_CLASS} dangerouslySetInnerHTML={{ __html: html }} />
    </ImageErrorGuard>
  );
}
```

- [ ] **Step 8: Run the whole suite and the type checker**

Run: `npm test`
Expected: PASS.

Run: `npx tsc --noEmit -p tsconfig.json`
Expected: errors ONLY in the five files Task 8 rewires (`about/page.tsx`,
`blog/page.tsx`, `blog/[slug]/page.tsx`, `post-card.tsx`, `rich-text.tsx`), and
none anywhere else. Vitest does not type check, so a green suite says nothing
about whether this file compiles. An earlier run of this plan shipped a
`sanitize.ts` that passed every test and failed the build.

- [ ] **Step 9: Commit**

```bash
git add src/cms/sanitize.ts src/cms/sanitize.test.ts src/components/content package.json package-lock.json
git commit -m "Render CMS rich text as sanitised HTML"
```

---

## Task 8: Wire the three content pages

**Files:**
- Modify: `src/app/(public)/about/page.tsx`
- Modify: `src/app/(public)/blog/page.tsx`
- Modify: `src/app/(public)/blog/[slug]/page.tsx`
- Modify: `src/components/blog/post-card.tsx`
- Modify: `src/app/api/health/route.ts`
- Modify: `next.config.ts`
- Modify: `docker-compose.yml`

**Interfaces:**
- Consumes: `cmsFetch`, `isProductionBuildPhase` from `src/cms/fetch.ts`; the five queries from `src/cms/queries.ts`; `TAG_ABOUT`, `TAG_POSTS` from `src/cms/tags.ts`; `assetUrl` from `src/cms/env.ts`; the types from `src/types/content.ts`.
- Produces: three pages reading Directus, and `/api/health` reporting `{"ok":true,"firebaseProjectId":"...","cms":"https://cms-staging.fikia.app"}`.

Every distinction the current pages draw is kept. A failed read and an empty result are not the same thing, and collapsing them turns an outage into "there are no posts".

- [ ] **Step 1: Rewrite the About page's data loading**

In `src/app/(public)/about/page.tsx`, replace the imports and `getAboutContent` with the following, and leave the entire returned markup unchanged except for the two edits in Step 2:

```tsx
import { FaqAccordion, type FaqItem } from "@/components/about/faq-accordion";
import { RichText } from "@/components/content/rich-text";
import { cmsFetch, isProductionBuildPhase } from "@/cms/fetch";
import { ABOUT_PAGE_QUERY, FAQ_QUERY, TEAM_QUERY } from "@/cms/queries";
import { TAG_ABOUT } from "@/cms/tags";
import type { AboutContent, AboutPage, FaqEntry, TeamMember } from "@/types/content";

// This route renders per request rather than being prerendered with tagged
// revalidation. See README's "How publishing reaches the live site". The
// reasoning was written about Sanity's CDN and the conclusion still holds for
// Directus: reading fresh on every request is what makes a publish show up on
// the very next load, and this site's traffic makes that cheap.
export const dynamic = "force-dynamic";

// Unlike the blog, an About page with no heading, no intro, no FAQ and no team
// is never a legitimate state. Reaching this only happens when Directus could
// not be reached, so it is kept apart from a normal empty result and given its
// own message rather than silently rendering a blank page.
async function getAboutContent(): Promise<AboutContent | null> {
  try {
    // Three reads rather than Sanity's one query, run together. They go to our
    // own server, so the extra two cost nothing that matters.
    const [page, faqs, team] = await Promise.all([
      cmsFetch<AboutPage>({ query: ABOUT_PAGE_QUERY, tags: [TAG_ABOUT] }),
      cmsFetch<FaqEntry[]>({ query: FAQ_QUERY, tags: [TAG_ABOUT] }),
      cmsFetch<TeamMember[]>({ query: TEAM_QUERY, tags: [TAG_ABOUT] }),
    ]);
    return { page, faqs, team };
  } catch (error) {
    // During the build's initial static generation there is no previously
    // built page to fall back to, so swallowing this would bake the
    // unavailable message into the static HTML and ship it until source
    // changes force a rebuild. Fail the build instead.
    if (isProductionBuildPhase()) {
      throw error;
    }
    console.error("Failed to fetch About content from the CMS:", error);
    return null;
  }
}
```

- [ ] **Step 2: Adjust the two places the About markup names a field**

In the same file, change the destructuring line:

```tsx
  const { page, faqs, team } = content;
  const heading = page?.heading ?? null;
  const intro = page?.intro ?? null;
```

and change the team card's React key from `member._id` to `member.id`:

```tsx
              <div
                key={member.id}
                className="flex flex-col items-center text-center bg-white rounded-2xl border border-kelele-gray-border p-6"
              >
```

Everything else in the returned markup stays exactly as it is, including the FAQ mapping, which still reads:

```tsx
  const items: FaqItem[] = faqs.map((entry) => ({
    question: entry.question,
    answer: <RichText value={entry.answer} />,
  }));
```

- [ ] **Step 3: Rewrite the blog index's data loading**

In `src/app/(public)/blog/page.tsx`, replace the imports and `getPosts`:

```tsx
import { PostCard } from "@/components/blog/post-card";
import { cmsFetch, isProductionBuildPhase } from "@/cms/fetch";
import { POSTS_QUERY } from "@/cms/queries";
import { TAG_POSTS } from "@/cms/tags";
import type { PostListItem } from "@/types/content";

export const metadata = {
  title: "Blog | Kelele Collective",
};

// See the About page for why this is force-dynamic rather than prerendered.
export const dynamic = "force-dynamic";

// null means the fetch failed and nothing is known; [] means the CMS was
// reached and genuinely has no posts. Collapsing those into one empty state
// makes an outage indistinguishable from a quiet blog.
async function getPosts(): Promise<PostListItem[] | null> {
  try {
    return await cmsFetch<PostListItem[]>({ query: POSTS_QUERY, tags: [TAG_POSTS] });
  } catch (error) {
    // See the About page's getAboutContent for why build-time failures must
    // fail the build rather than get caught here.
    if (isProductionBuildPhase()) {
      throw error;
    }
    console.error("Failed to fetch posts from the CMS:", error);
    return null;
  }
}
```

Then change the one key in the markup from `post._id` to `post.id`:

```tsx
            <PostCard key={post.id} post={post} />
```

- [ ] **Step 4: Rewrite the single post page**

In `src/app/(public)/blog/[slug]/page.tsx`, replace the imports and `getPost`:

```tsx
import Image from "next/image";
import { notFound } from "next/navigation";
import { RichText } from "@/components/content/rich-text";
import { assetUrl } from "@/cms/env";
import { cmsFetch } from "@/cms/fetch";
import { postQuery } from "@/cms/queries";
import { TAG_POSTS } from "@/cms/tags";
import type { Post } from "@/types/content";

// See the About page for why this is force-dynamic rather than prerendered.
export const dynamic = "force-dynamic";

// In this Next version route params arrive as a Promise and must be awaited.
type Props = { params: Promise<{ slug: string }> };

// undefined means the fetch threw and nothing is known about this slug; null
// means the CMS was reached and genuinely has no post at that slug. Collapsing
// those into one 404 turns an outage into a real post reading as deleted,
// which also invites a search engine to de-index it.
async function getPost(slug: string): Promise<Post | null | undefined> {
  try {
    // Directus answers a filtered read with a list, even when the filter can
    // match only one row, so the first element is the post or there is none.
    const posts = await cmsFetch<Post[]>({ query: postQuery(slug), tags: [TAG_POSTS] });
    return posts[0] ?? null;
  } catch (error) {
    console.error(`Failed to fetch post "${slug}" from the CMS:`, error);
    return undefined;
  }
}
```

Then change the three places the markup names a field. The date:

```tsx
  const published = post.published_at
    ? new Date(post.published_at).toLocaleDateString("en-GB", {
        timeZone: "Africa/Kampala",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;
```

The byline, in both `generateMetadata` and the body, reads `post.author_name` instead of `post.authorName`. And the cover image:

```tsx
      {post.cover_image ? (
        <Image
          src={assetUrl(post.cover_image)}
          alt={post.cover_image_alt ?? ""}
          width={1440}
          height={810}
          className="mt-8 h-auto w-full rounded-2xl"
          priority
        />
      ) : null}
```

- [ ] **Step 5: Update the post card**

In `src/components/blog/post-card.tsx`, change the import of `urlForImage` to `assetUrl`:

```tsx
import { assetUrl } from "@/cms/env";
```

and the three field reads:

```tsx
  const published = formatDate(post.published_at ?? undefined);
```

```tsx
      {post.cover_image ? (
        <Image
          src={assetUrl(post.cover_image)}
          alt={post.cover_image_alt ?? ""}
          width={1200}
          height={630}
          className="h-48 w-full object-cover"
        />
      ) : null}
```

and `post.authorName` becomes `post.author_name` in the byline line. Everything else stays.

Directus can resize an image on the way out, but `next/image` is already doing that work here and adding a second resize would only make the first one pointless. The asset address is handed to `next/image` unchanged.

- [ ] **Step 6: Update the health route**

Replace `src/app/api/health/route.ts` with:

```ts
import { NextResponse } from "next/server";
import { cmsUrl } from "@/cms/env";

// Both values are already inlined in the client bundle, so this exposes
// nothing new. It exists so a deploy can assert which environment it just
// built rather than inferring it. Pointing an environment at the wrong CMS is
// silent otherwise, and a staging build wired to the production CMS would let
// a staging edit change live content.
export async function GET() {
  return NextResponse.json({
    ok: true,
    firebaseProjectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    cms: cmsUrl,
  });
}
```

- [ ] **Step 7: Add the Directus image host and the frame-ancestors header**

Replace `next.config.ts` with:

```ts
import type { NextConfig } from "next";

// Read at build time on purpose. Both the image host below and the
// frame-ancestors header need a literal value in the built output, and a
// missing one should stop the build rather than produce a site whose images
// are all broken and whose preview pane is blank.
const cmsUrl = process.env.NEXT_PUBLIC_CMS_URL;
if (!cmsUrl) {
  throw new Error(
    "Missing NEXT_PUBLIC_CMS_URL. Set it in .env.local locally, and as a build argument in docker-compose.yml before deploying.",
  );
}
const cmsOrigin = new URL(cmsUrl).origin;

const nextConfig: NextConfig = {
  output: "standalone",
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "firebasestorage.googleapis.com",
      },
      {
        protocol: "https",
        hostname: "storage.googleapis.com",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: new URL(cmsUrl).hostname,
      },
    ],
  },
  // Directus shows the live page inside a frame in its preview pane. A browser
  // refuses that unless the framed site names the framing origin here, and
  // Directus refuses to load it unless its own frame-src names the site. Both
  // sides have to agree or the pane is blank with no error on the page.
  //
  // frame-ancestors is the only directive set. Adding a wider policy here
  // would be a separate change with its own testing.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: `frame-ancestors 'self' ${cmsOrigin}`,
          },
        ],
      },
    ];
  },
};

export default nextConfig;
```

- [ ] **Step 8: Add the build argument in BOTH places, and keep the Sanity pair**

A `NEXT_PUBLIC_*` value has to be declared in two files or the deploy build
fails. Compose passing a build argument the Dockerfile never declares with `ARG`
is silently discarded, the variable is unset inside the builder, and
`next.config.ts` throws. Nothing local catches this, because a local build reads
`.env.local` instead.

In `docker-compose.yml`, under `services.web.build.args`, ADD the CMS line and
leave the two Sanity lines in place:

```yaml
        NEXT_PUBLIC_CMS_URL: ${NEXT_PUBLIC_CMS_URL:?set in .env}
        # The two below are kept deliberately until Sanity is removed in
        # Task 14. `sanity.config.ts` calls `required()` on them at module
        # scope and `/studio` still exists, so dropping them here makes the
        # built image throw for an editor at runtime. Task 14 removes all
        # three Sanity references at once.
        NEXT_PUBLIC_SANITY_PROJECT_ID: ${NEXT_PUBLIC_SANITY_PROJECT_ID:?set in .env}
        NEXT_PUBLIC_SANITY_DATASET: ${NEXT_PUBLIC_SANITY_DATASET:?set in .env}
```

In `Dockerfile`, beside the existing `ARG` lines, add:

```
ARG NEXT_PUBLIC_CMS_URL
```

in the `ENV` block below them:

```
ENV NEXT_PUBLIC_CMS_URL=$NEXT_PUBLIC_CMS_URL
```

and in the `RUN for v in ...` guard further down, which refuses to build when any
inlined value is empty, add `NEXT_PUBLIC_CMS_URL` to the list and name the CMS in
the comment above it. Every other inlined value is already in that list. Missing
one there is the same defect as missing the `ARG`, one layer quieter: the build
still fails, but later and with a message about configuration rather than about a
missing deploy argument.

Prove the guard refuses. Build once with `--build-arg NEXT_PUBLIC_CMS_URL=` and
confirm it stops at the guard with `ERROR: build arg NEXT_PUBLIC_CMS_URL is
empty`, then build again with a real value and confirm it succeeds. A guard
nobody has seen refuse anything is not a guard.

Verify by building the image with the arguments passed explicitly, not by
relying on `.env.local`, because that file is exactly what hides this failure.

- [ ] **Step 9: Point local development at staging Directus**

Add to `.env.local`:

```bash
NEXT_PUBLIC_CMS_URL=https://cms-staging.fikia.app
CMS_PREVIEW_TOKEN=<the staging preview token from pass>
```

Local development reads the staging CMS. Never point it at production.

- [ ] **Step 10: Run the real build**

Run: `npm run build`
Expected: the build succeeds. An ad-hoc type check is not a substitute here: different invocations resolve different config graphs, and the Docker build runs this exact command.

- [ ] **Step 11: Look at the pages**

Run `npm run dev`, then open `http://localhost:3000/about` and `http://localhost:3000/blog` and confirm by eye: the About heading, the intro paragraph, the FAQ accordion and the team cards all render, and the blog index shows its empty state rather than an error. Content is only migrated in Task 11, so the About page will be empty until then. What matters here is that the page renders its structure and reports no error.

Take a screenshot of `/about`. A 200 with the wrong content is still broken.

- [ ] **Step 12: Commit**

```bash
git add src/app src/components next.config.ts docker-compose.yml
git commit -m "Point the content pages at Directus"
```

---

## Task 9: Preview

**Files:**
- Create: `src/lib/redirect-target.ts`
- Test: `src/lib/redirect-target.test.ts`
- Create: `src/lib/timing-safe-equal.ts`
- Test: `src/lib/timing-safe-equal.test.ts`
- Create: `src/app/api/preview/enable/route.ts`
- Modify: `src/app/api/draft-mode/disable/route.ts`

**Interfaces:**
- Consumes: `draftMode` from `next/headers`.
- Produces: `resolveRedirectTarget(requested: string | null): string`, `timingSafeEqualString(a: string, b: string): boolean`, and `GET /api/preview/enable?key=<secret>&redirect=<path>`.

The redirect guard already exists inside the disable route and is moved out so both routes share one copy. Two copies of a same-site check is two places for it to drift.

- [ ] **Step 1: Write the failing redirect guard test**

Create `src/lib/redirect-target.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { resolveRedirectTarget } from "./redirect-target";

describe("resolveRedirectTarget", () => {
  it("keeps an ordinary path", () => {
    expect(resolveRedirectTarget("/about")).toBe("/about");
  });

  it("keeps the query string and the fragment", () => {
    expect(resolveRedirectTarget("/blog?page=2#top")).toBe("/blog?page=2#top");
  });

  it("falls back to the home page when nothing was asked for", () => {
    expect(resolveRedirectTarget(null)).toBe("/");
    expect(resolveRedirectTarget("")).toBe("/");
  });

  it("refuses an absolute address on another site", () => {
    expect(resolveRedirectTarget("https://evil.example/steal")).toBe("/");
  });

  it("refuses a bare hostname, which is not the shape a same-site target has", () => {
    expect(resolveRedirectTarget("evil.example")).toBe("/");
  });

  it("refuses a protocol-relative address, which a browser reads as another site", () => {
    expect(resolveRedirectTarget("//evil.example")).toBe("/");
  });

  it("refuses a backslash variant, which the URL parser normalises to the same thing", () => {
    expect(resolveRedirectTarget("/\\evil.example")).toBe("/");
    expect(resolveRedirectTarget("/\\/evil.example")).toBe("/");
  });
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `npx vitest run src/lib/redirect-target.test.ts`
Expected: FAIL, cannot find module `./redirect-target`.

- [ ] **Step 3: Move the implementation out of the disable route**

Create `src/lib/redirect-target.ts` holding exactly what `src/app/api/draft-mode/disable/route.ts` has today, comments included:

```ts
// Used only to detect whether a resolved URL stayed on the same origin. The
// value itself is never dereferenced; RFC 2606 reserves .invalid for exactly
// this kind of placeholder, so nothing will ever legitimately resolve here.
const PLACEHOLDER_ORIGIN = "http://redirect-guard.invalid";

export function resolveRedirectTarget(requested: string | null): string {
  // Require an actual absolute path up front. This also rejects a bare
  // "evil.example" or a percent-encoded "%2f%2fevil.example", which would
  // otherwise resolve harmlessly relative to our own origin but are not the
  // shape a same-site redirect target should have.
  if (!requested || !requested.startsWith("/")) {
    return "/";
  }

  let resolved: URL;
  try {
    resolved = new URL(requested, PLACEHOLDER_ORIGIN);
  } catch {
    return "/";
  }

  // A leading "//" is browser-parsed as protocol-relative, and a leading "/\"
  // or "/\/" gets normalized to the same thing by the WHATWG URL parser for
  // http/https (backslash is a path separator for special schemes) before a
  // browser ever sees it. Both resolve off this origin, so comparing the
  // resolved origin against the placeholder catches every variant of that
  // trick in one place instead of enumerating prefixes one by one.
  if (resolved.origin !== PLACEHOLDER_ORIGIN) {
    return "/";
  }

  return resolved.pathname + resolved.search + resolved.hash;
}
```

Then replace the whole of `src/app/api/draft-mode/disable/route.ts` with:

```ts
import { draftMode } from "next/headers";
import { redirect } from "next/navigation";
import { resolveRedirectTarget } from "@/lib/redirect-target";

export async function GET(request: Request) {
  const draft = await draftMode();
  draft.disable();

  const requested = new URL(request.url).searchParams.get("redirect");
  redirect(resolveRedirectTarget(requested));
}
```

- [ ] **Step 4: Run the tests and make sure they pass**

Run: `npx vitest run src/lib/redirect-target.test.ts`
Expected: PASS, 7 tests.

- [ ] **Step 5: Write the failing secret comparison test**

Create `src/lib/timing-safe-equal.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { timingSafeEqualString } from "./timing-safe-equal";

describe("timingSafeEqualString", () => {
  it("accepts two identical secrets", () => {
    expect(timingSafeEqualString("s3cret-value", "s3cret-value")).toBe(true);
  });

  it("rejects two different secrets of the same length", () => {
    expect(timingSafeEqualString("s3cret-value", "s3cret-valur")).toBe(false);
  });

  it("rejects secrets of different lengths without throwing", () => {
    expect(timingSafeEqualString("short", "much-longer-secret")).toBe(false);
  });

  it("rejects an empty presented value against a real secret", () => {
    expect(timingSafeEqualString("", "s3cret-value")).toBe(false);
  });

  it("rejects a value that only shares a prefix", () => {
    expect(timingSafeEqualString("s3cret", "s3cret-value")).toBe(false);
  });
});
```

- [ ] **Step 6: Run it to make sure it fails**

Run: `npx vitest run src/lib/timing-safe-equal.test.ts`
Expected: FAIL, cannot find module `./timing-safe-equal`.

- [ ] **Step 7: Write the implementation**

Create `src/lib/timing-safe-equal.ts`:

```ts
import { createHash, timingSafeEqual } from "node:crypto";

// Comparing two secrets with === leaks how much of the secret a caller already
// has, through how long the comparison takes before it gives up.
//
// timingSafeEqual needs two buffers of equal length and throws otherwise, and a
// length check of our own would leak the length. Hashing both sides first gives
// two 32 byte buffers whatever went in, so there is nothing to check and
// nothing to leak.
export function timingSafeEqualString(a: string, b: string): boolean {
  const left = createHash("sha256").update(a).digest();
  const right = createHash("sha256").update(b).digest();
  return timingSafeEqual(left, right);
}
```

- [ ] **Step 8: Run the tests and make sure they pass**

Run: `npx vitest run src/lib/timing-safe-equal.test.ts`
Expected: PASS, 5 tests.

- [ ] **Step 9: Write the preview route**

Create `src/app/api/preview/enable/route.ts`:

```ts
import { draftMode } from "next/headers";
import { redirect } from "next/navigation";
import { resolveRedirectTarget } from "@/lib/redirect-target";
import { timingSafeEqualString } from "@/lib/timing-safe-equal";

// node:crypto is used below, so this must not run on the edge runtime.
export const runtime = "nodejs";

// Directus opens this in its preview pane. The key proves the request came
// from an editor rather than from anyone who guessed the address, and the
// redirect target is checked so this cannot be used to bounce a visitor off
// the site.
export async function GET(request: Request) {
  const secret = process.env.CMS_PREVIEW_SECRET;
  if (!secret) {
    console.error("[preview] CMS_PREVIEW_SECRET is not set, preview cannot be enabled");
    return new Response("Preview is not configured", { status: 500 });
  }

  const url = new URL(request.url);
  const presented = url.searchParams.get("key") ?? "";

  if (!timingSafeEqualString(presented, secret)) {
    console.error("[preview] rejected a request with a wrong preview key");
    return new Response("Invalid preview key", { status: 401 });
  }

  const draft = await draftMode();
  draft.enable();

  console.log("[preview] draft mode enabled");
  redirect(resolveRedirectTarget(url.searchParams.get("redirect")));
}
```

- [ ] **Step 10: Generate the preview secret and add it to both environments**

```bash
ssh newvps 'openssl rand -hex 32' | pass insert -m fikia/kelele-cms/preview-secret-staging
ssh newvps 'openssl rand -hex 32' | pass insert -m fikia/kelele-cms/preview-secret-prod
pass git push
```

Append to the staging site's `.env` on the server, reading each value through stdin:

```bash
{
  echo "NEXT_PUBLIC_CMS_URL=https://cms-staging.fikia.app"
  echo "CMS_PREVIEW_TOKEN=$(pass show fikia/kelele-cms/preview-token-staging | head -1)"
  echo "CMS_PREVIEW_SECRET=$(pass show fikia/kelele-cms/preview-secret-staging | head -1)"
} | ssh newvps 'cat >> /root/kelele_web_next_staging/.env && grep -c CMS /root/kelele_web_next_staging/.env'
```

Expected: `3`.

Do the same for `/root/kelele_web_next` with the production values and `https://cms.fikia.app`.

Add the same three to `.env.local`, using the staging values.

- [ ] **Step 11: Check the route by hand**

Run `npm run dev`, then:

```bash
echo "no key:    $(curl -s -o /dev/null -w '%{http_code}' 'http://localhost:3000/api/preview/enable?redirect=/about')"
echo "wrong key: $(curl -s -o /dev/null -w '%{http_code}' 'http://localhost:3000/api/preview/enable?key=wrong&redirect=/about')"
echo "right key: $(curl -s -o /dev/null -w '%{http_code}' "http://localhost:3000/api/preview/enable?key=$(pass show fikia/kelele-cms/preview-secret-staging | head -1)&redirect=/about")"
echo "off site:  $(curl -s -o /dev/null -w '%{redirect_url}' "http://localhost:3000/api/preview/enable?key=$(pass show fikia/kelele-cms/preview-secret-staging | head -1)&redirect=https://evil.example")"
```

Expected: `401`, `401`, `307`, and the last line redirects to a path on localhost, not to `evil.example`.

- [ ] **Step 12: Set the preview addresses in Directus**

In staging Directus, under Settings, Data Model, open each of `posts`, `faq_entries`, `team_members` and `about_page` and set the Preview URL.

For `posts`:

```
https://genius-staging.fikia.app/api/preview/enable?key=<staging preview secret>&redirect=/blog/{{slug}}
```

For the other three, which have no per-item page, point at the page they appear on:

```
https://genius-staging.fikia.app/api/preview/enable?key=<staging preview secret>&redirect=/about
```

Directus shows the available field placeholders under the field as you type it. If the preview pane's address bar shows a literal `{{slug}}` rather than a real slug, the placeholder syntax is wrong for this version: read the hint text under the field and use what it shows.

Set the production equivalents in production Directus, with the production address and the production secret.

- [ ] **Step 13: Run the whole suite and commit**

Run: `npm test`
Expected: PASS.

```bash
git add src/lib src/app/api
git commit -m "Add preview through a shared key, with one same-site redirect guard"
```

---

## Task 10: Publishing

**Files:**
- Modify: `src/app/api/revalidate/route.ts`

**Interfaces:**
- Consumes: `tagsForCollection`, `pathsForCollection` from `src/cms/tags.ts`; `timingSafeEqualString` from `src/lib/timing-safe-equal.ts`.
- Produces: `POST /api/revalidate` taking header `x-cms-revalidate-secret` and body `{"collection":"<name>"}`.

- [ ] **Step 1: Rewrite the route**

Replace the whole of `src/app/api/revalidate/route.ts` with:

```ts
import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { pathsForCollection, tagsForCollection } from "@/cms/tags";
import { timingSafeEqualString } from "@/lib/timing-safe-equal";

// node:crypto is used below, so this must not run on the edge runtime.
export const runtime = "nodejs";

// A Directus flow calls this on every content change. If it stops working the
// site keeps serving stale content while the CMS shows the change as saved, so
// every branch below logs. `docker logs <container>` is the only place the
// operator can see which one was taken.
//
// Sanity signed the request body and next-sanity verified the signature.
// Directus sends a header instead, so the check is a constant time comparison
// of a shared secret. Staging and production must hold different secrets.
export async function POST(req: NextRequest) {
  const secret = process.env.CMS_REVALIDATE_SECRET;
  if (!secret) {
    console.error("[revalidate] CMS_REVALIDATE_SECRET is not set, refusing the request");
    return new NextResponse("Revalidation is not configured", { status: 500 });
  }

  const presented = req.headers.get("x-cms-revalidate-secret") ?? "";
  if (!timingSafeEqualString(presented, secret)) {
    console.error("[revalidate] rejected a request with a wrong secret");
    return new NextResponse("Invalid secret", { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as { collection?: string } | null;

  if (!body?.collection) {
    console.error("[revalidate] request body carried no collection");
    return new NextResponse("Bad request", { status: 400 });
  }

  const tags = tagsForCollection(body.collection);
  const paths = pathsForCollection(body.collection);

  if (tags.length === 0) {
    // 200 on purpose: retrying will not help, and a failing flow in the
    // Directus console would hide the real cause. The log is the signal.
    console.error(
      `[revalidate] no cache tag is mapped for collection "${body.collection}", nothing was revalidated`,
    );
    return NextResponse.json({ revalidated: false, collection: body.collection, tags: [] });
  }

  for (const tag of tags) {
    // { expire: 0 } is what this Next version's docs prescribe for a webhook
    // caller: the tag must be gone by the time this response is returned, not
    // merely marked stale for the next visitor. revalidateTag's second
    // argument is required here, not optional as in earlier Next versions.
    revalidateTag(tag, { expire: 0 });
  }

  for (const { path, type } of paths) {
    // Belt and braces alongside revalidateTag: revalidateTag expires the fetch
    // tag Next attached to the route's cache entry, while revalidatePath
    // expires the route directly through its soft path tag. The docs call
    // these complementary rather than redundant.
    revalidatePath(path, type);
  }

  console.log(
    `[revalidate] ${body.collection} invalidated ${tags.join(", ")}` +
      (paths.length > 0 ? ` and revalidated ${paths.map((p) => p.path).join(", ")}` : ""),
  );
  return NextResponse.json({
    revalidated: true,
    collection: body.collection,
    tags,
    paths: paths.map((p) => p.path),
  });
}
```

- [ ] **Step 2: Generate the two revalidate secrets**

They must differ. Today the routes are uncached so a crossed secret is inert, but the moment caching comes back a staging change signed with production's secret would expire production's cache.

```bash
ssh newvps 'openssl rand -hex 32' | pass insert -m fikia/kelele-cms/revalidate-secret-staging
ssh newvps 'openssl rand -hex 32' | pass insert -m fikia/kelele-cms/revalidate-secret-prod
pass git push
```

Append `CMS_REVALIDATE_SECRET` to each site's server `.env` the same way as in Task 9 Step 10, and to `.env.local` with the staging value.

- [ ] **Step 3: Check the route by hand**

Run `npm run dev`, then:

```bash
SECRET="$(pass show fikia/kelele-cms/revalidate-secret-staging | head -1)"
echo "no secret:    $(curl -s -o /dev/null -w '%{http_code}' -X POST localhost:3000/api/revalidate -H 'Content-Type: application/json' -d '{"collection":"posts"}')"
echo "wrong secret: $(curl -s -o /dev/null -w '%{http_code}' -X POST localhost:3000/api/revalidate -H 'Content-Type: application/json' -H 'x-cms-revalidate-secret: wrong' -d '{"collection":"posts"}')"
echo "no body:      $(curl -s -o /dev/null -w '%{http_code}' -X POST localhost:3000/api/revalidate -H 'Content-Type: application/json' -H "x-cms-revalidate-secret: $SECRET" -d '{}')"
echo "unknown:      $(curl -s -X POST localhost:3000/api/revalidate -H 'Content-Type: application/json' -H "x-cms-revalidate-secret: $SECRET" -d '{"collection":"widgets"}')"
echo "good:         $(curl -s -X POST localhost:3000/api/revalidate -H 'Content-Type: application/json' -H "x-cms-revalidate-secret: $SECRET" -d '{"collection":"posts"}')"
```

Expected: `401`, `401`, `400`, then a 200 body with `"revalidated":false`, then a 200 body with `"revalidated":true` and both blog paths listed.

- [ ] **Step 4: Build the Directus flow**

In staging Directus, Settings, Flows, create a flow named `Revalidate the site`:

- Trigger: Event Hook, type Action (Non-Blocking).
- Scope: `items.create`, `items.update`, `items.delete`.
- Collections: `about_page`, `faq_entries`, `team_members`, `posts`.
- One operation, "Webhook / Request URL":
  - Method `POST`
  - URL `https://genius-staging.fikia.app/api/revalidate`
  - Header `x-cms-revalidate-secret` with the staging secret
  - Header `Content-Type` with `application/json`
  - Body `{"collection": "{{$trigger.collection}}"}`

Action rather than Filter on purpose: a blocking trigger would hold the editor's save open while our site answers, and a site that is slow or down would make saving look broken.

Build the production equivalent in production Directus, with the production address and the production secret.

- [ ] **Step 5: Verify the flow reaches the site**

Save any change in staging Directus, then:

```bash
ssh newvps 'docker logs --since 2m kelele-web-next-staging 2>&1 | grep "\[revalidate\]"'
```

Expected: a line naming the collection and the tags. If it reads "no cache tag is mapped for collection", the placeholder in the flow body did not resolve and is being sent literally; open the flow's own log in Directus to see what it actually posted.

- [ ] **Step 6: Run the suite and commit**

Run: `npm test`
Expected: PASS.

```bash
git add src/app/api/revalidate/route.ts
git commit -m "Accept the publish callback from Directus on a shared secret"
```

---

## Task 11: Move the content

**Files:**
- Create: `scripts/migrate-to-directus.mjs`

**Interfaces:**
- Consumes: the running Directus from Task 1 and the Sanity project `4gcqv0s2`.
- Produces: the About page, 5 FAQ entries and 2 team members present in Directus.

- [ ] **Step 1: Add the Portable Text to HTML converter**

```bash
npm install --save-dev @portabletext/to-html
```

It is a development dependency because it is only used by this one-off script, and it is removed in Task 14 along with everything else Sanity.

- [ ] **Step 2: Write the script**

Create `scripts/migrate-to-directus.mjs`:

```js
// One-off, idempotent content move from Sanity to Directus.
//
//   DIRECTUS_TOKEN=<admin static token> node scripts/migrate-to-directus.mjs \
//     --cms https://cms-staging.fikia.app
//
// The token is passed inline on purpose. It is never written into any .env
// file, never a build argument, and never needed by the running site.
import { toHTML } from "@portabletext/to-html";

const args = process.argv.slice(2);
const cmsFlag = args.indexOf("--cms");
const cms = cmsFlag === -1 ? null : args[cmsFlag + 1];
const token = process.env.DIRECTUS_TOKEN;

const ALLOWED = ["https://cms-staging.fikia.app", "https://cms.fikia.app"];

if (!cms) {
  console.error("Missing --cms. Pass the full address of the Directus to write to.");
  process.exit(1);
}
if (!ALLOWED.includes(cms)) {
  console.error(`Refusing to write to ${cms}. Allowed: ${ALLOWED.join(", ")}`);
  process.exit(1);
}
if (!token) {
  console.error("Missing DIRECTUS_TOKEN. Pass an admin static token inline, not in .env.");
  process.exit(1);
}

// Sanity's published content is readable without a token on a public dataset,
// and this reads the same dataset the matching site reads.
const SANITY_PROJECT = "4gcqv0s2";
const dataset = cms === "https://cms.fikia.app" ? "production" : "staging";

const QUERY = `{
  "about": *[_type == "aboutPage"][0]{ heading, intro },
  "faqs": *[_type == "faq"] | order(order asc) { question, answer, order },
  "team": *[_type == "teamMember"] | order(order asc) { name, initials, role, order }
}`;

// The link annotation is the only custom mark in this content, and the default
// serializer would drop its href. Everything else is a standard block.
const html = (blocks) =>
  blocks
    ? toHTML(blocks, {
        components: {
          marks: {
            link: ({ children, value }) =>
              `<a href="${value?.href ?? ""}">${children}</a>`,
          },
        },
      })
    : "";

async function directus(path, init = {}) {
  const res = await fetch(new URL(path, cms), {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = (await res.text()).slice(0, 300);
    throw new Error(`${init.method ?? "GET"} ${path} failed: ${res.status} ${body}`);
  }
  return res.status === 204 ? null : (await res.json()).data;
}

// Idempotent: an item that already exists is updated in place rather than
// added a second time. Matching is on the field a human would use to say "the
// same one", which is why it is the question and the name rather than an id.
async function upsert(collection, matchField, rows) {
  let created = 0;
  let updated = 0;
  for (const row of rows) {
    const filter = encodeURIComponent(JSON.stringify({ [matchField]: { _eq: row[matchField] } }));
    const existing = await directus(`/items/${collection}?filter=${filter}&fields=id&limit=1`);
    if (existing.length > 0) {
      await directus(`/items/${collection}/${existing[0].id}`, {
        method: "PATCH",
        body: JSON.stringify(row),
      });
      updated += 1;
    } else {
      await directus(`/items/${collection}`, { method: "POST", body: JSON.stringify(row) });
      created += 1;
    }
  }
  return { created, updated };
}

const sanityUrl =
  `https://${SANITY_PROJECT}.api.sanity.io/v2026-08-01/data/query/${dataset}` +
  `?query=${encodeURIComponent(QUERY)}`;

const res = await fetch(sanityUrl);
if (!res.ok) {
  console.error(`Reading Sanity failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
  process.exit(1);
}
const { result } = await res.json();

console.log(`Reading Sanity dataset "${dataset}", writing to ${cms}`);
console.log(`  about page: ${result.about ? "found" : "MISSING"}`);
console.log(`  faqs:       ${result.faqs.length}`);
console.log(`  team:       ${result.team.length}`);

try {
  // A singleton is updated rather than created: Directus made the one row when
  // the collection was created.
  await directus("/items/about_page", {
    method: "PATCH",
    body: JSON.stringify({
      heading: result.about?.heading ?? "",
      intro: html(result.about?.intro),
    }),
  });
  console.log("  about page written");

  const faqs = await upsert(
    "faq_entries",
    "question",
    result.faqs.map((f) => ({
      question: f.question,
      answer: html(f.answer),
      sort_order: f.order,
      status: "published",
    })),
  );
  console.log(`  faq_entries: ${faqs.created} created, ${faqs.updated} updated`);

  const team = await upsert(
    "team_members",
    "name",
    result.team.map((m) => ({
      name: m.name,
      initials: m.initials,
      role: m.role ?? null,
      sort_order: m.order,
      status: "published",
    })),
  );
  console.log(`  team_members: ${team.created} created, ${team.updated} updated`);

  console.log("Done.");
} catch (error) {
  console.error(`Migration failed against ${cms}: ${error.message}`);
  process.exitCode = 1;
}
```

- [ ] **Step 3: Run it against staging**

```bash
DIRECTUS_TOKEN="$(pass show fikia/kelele-cms/admin-token-staging | head -1)" \
  node scripts/migrate-to-directus.mjs --cms https://cms-staging.fikia.app
```

Generate that admin static token in staging Directus first, on the administrator user's page, and store it at `pass fikia/kelele-cms/admin-token-staging`.

Expected: `faqs: 5`, `team: 2`, the About page written, and 5 plus 2 items created. A run reporting 0 and a run reporting 5 must not look the same, which is why the counts are printed.

- [ ] **Step 4: Run it a second time and confirm nothing is duplicated**

Run the same command again.

Expected: `0 created, 5 updated` and `0 created, 2 updated`. If anything is created on the second run, the matching is wrong and running it again would multiply the content.

- [ ] **Step 5: Refuse a wrong target**

```bash
DIRECTUS_TOKEN=unused node scripts/migrate-to-directus.mjs --cms https://cms.example.invalid
```

Expected: exits 1 with `Refusing to write to`. The guard is checked rather than assumed.

- [ ] **Step 6: Check every item by eye**

Open `http://localhost:3000/about` beside `https://genius.kelelecollective.org/about` and compare: the heading, the intro paragraph, all 5 questions and their answers, and both team members with their initials and roles. There are 8 items, so this takes minutes.

Pay particular attention to the FAQ answer that links to `/apply`: that link is the reason the answers were modelled as rich text at all. Confirm it is present and still points at `/apply`.

- [ ] **Step 7: Commit**

```bash
git add scripts/migrate-to-directus.mjs package.json package-lock.json
git commit -m "Add the one-off content move from Sanity to Directus"
```

---

## Task 12: Staging cutover

**Files:**
- Modify: `.github/workflows/deploy-staging.yml`
- Modify: `.github/workflows/deploy-production.yml`

**Interfaces:**
- Consumes: everything from Tasks 1 to 11.
- Produces: staging serving its content from Directus.

- [ ] **Step 1: Update both deploy health assertions**

In `.github/workflows/deploy-staging.yml`, replace the last step's assertion:

```yaml
      # A staging build wired to the production CMS would let a staging edit
      # change live content. The address is inlined at build time, so the
      # running container is the only place it can be confirmed.
      - name: Verify staging reads the staging CMS
        run: |
          found=$(ssh -i ~/.ssh/deploy_key -o IdentitiesOnly=yes root@${{ secrets.DEPLOY_HOST }} \
            'curl -s http://127.0.0.1:8035/api/health')
          echo "health: $found"
          echo "$found" | grep -q '"cms":"https://cms-staging.fikia.app"'
```

In `.github/workflows/deploy-production.yml`, make the matching change on port 8032 asserting `"cms":"https://cms.fikia.app"`.

- [ ] **Step 2: Run the real build and the suite one last time**

```bash
npm test && npm run build
```

Expected: both pass.

- [ ] **Step 3: Merge to develop and let staging deploy**

```bash
git add .github/workflows
git commit -m "Assert the CMS address in both deploy health checks"
git checkout develop
git merge --no-ff cms/directus
git push origin develop
```

Watch the workflow. It must reach the CMS assertion and pass it.

- [ ] **Step 4: Verify staging end to end**

Each line is a check to run, and the answer is recorded, not assumed.

```bash
echo "about:  $(curl -s -u "$STAGING_USER:$STAGING_PASS" -o /dev/null -w '%{http_code}' https://genius-staging.fikia.app/about)"
echo "blog:   $(curl -s -u "$STAGING_USER:$STAGING_PASS" -o /dev/null -w '%{http_code}' https://genius-staging.fikia.app/blog)"
echo "health: $(ssh newvps 'curl -s http://127.0.0.1:8035/api/health')"
echo "frame-ancestors: $(curl -s -u "$STAGING_USER:$STAGING_PASS" -D - -o /dev/null https://genius-staging.fikia.app/about | grep -i content-security-policy)"
```

Then, by hand:

- The About page shows the heading, the intro, all 5 FAQ entries and both team members. Screenshot it.
- Create a blog post in staging Directus with status `draft`. Confirm it does NOT appear at `/blog`.
- Open that post's preview pane in Directus. Confirm the site appears inside it and shows the draft. If the pane is blank, the two CSP settings disagree: check the site's `frame-ancestors` header against Directus's `CONTENT_SECURITY_POLICY_DIRECTIVES__FRAME_SRC`.
- Set the post to `published`. Time how long until it appears at `/blog`. Record the number of seconds.
- Open the post's own address and confirm the body, the date and the byline render.
- Sign in as the Content editor test user, change the About heading, save, and confirm the live page changes.
- Ask for a post that does not exist, `/blog/no-such-post`, and confirm a real 404 rather than a server error.
- Stop staging Directus with `docker stop kelele-cms-directus-staging`, load `/about`, and confirm the site serves its "temporarily unavailable" message rather than failing. Start it again with `docker start kelele-cms-directus-staging`.

The staging site sits behind HTTP basic auth, so the Directus preview pane will ask for those credentials inside the frame the first time. Note whether it did, because production has no such wall and will behave differently.

- [ ] **Step 5: Delete the test post and report**

Delete the blog post created in Step 4 from staging Directus.

Report: which of the eight checks passed, the publish-to-live time in seconds, and anything not tested.

---

## Task 13: Production cutover

**Interfaces:**
- Consumes: a verified staging from Task 12.
- Produces: production serving its content from Directus.

Content goes into production Directus BEFORE the code that reads it. The other order leaves the live About page empty for the length of a deploy.

- [ ] **Step 1: Move the production content**

```bash
DIRECTUS_TOKEN="$(pass show fikia/kelele-cms/admin-token-prod | head -1)" \
  node scripts/migrate-to-directus.mjs --cms https://cms.fikia.app
```

Generate that token in production Directus first and store it at `pass fikia/kelele-cms/admin-token-prod`.

Expected: the same counts as staging. Check each item by eye against the live Sanity-backed page, which is still serving.

- [ ] **Step 2: Confirm the production server .env is complete**

```bash
ssh newvps 'grep -c "^NEXT_PUBLIC_CMS_URL\|^CMS_PREVIEW_TOKEN\|^CMS_PREVIEW_SECRET\|^CMS_REVALIDATE_SECRET" /root/kelele_web_next/.env'
```

Expected: `4`. A missing one is not a crash: it is a site that renders empty or a preview that 500s.

- [ ] **Step 3: Merge to main and let production deploy**

```bash
git checkout main
git merge --no-ff develop
git push origin main
```

Watch the workflow reach and pass the CMS assertion.

- [ ] **Step 4: Verify production**

Run the same eight checks as Task 12 Step 4 against `https://genius.kelelecollective.org`, with no basic auth. Screenshot the About page. Record the publish-to-live time.

Do not create a test blog post on production. Verify publishing by making a small reversible edit to the About heading, timing it, and putting the original text back.

- [ ] **Step 5: Report**

Report which checks passed, the publish-to-live time, and anything not tested.

---

## Task 14: Remove Sanity

Do this only after production has been running on Directus and the user is satisfied. Until this task lands, a rollback is a revert and a redeploy, because the Sanity code and its datasets are still in place.

**Files:**
- Delete: `src/sanity/**`, `src/app/studio/**`, `src/app/api/draft-mode/enable/route.ts`, `sanity.config.ts`, `sanity.cli.ts`, `scripts/migrate-content.mjs`, `scripts/seed-content.mjs`, `scripts/seed-content.test.mjs`
- Modify: `src/proxy.ts`, `package.json`, `AGENTS.md`, `README.md`, the staging nginx vhost comment

- [ ] **Step 1: Confirm nothing still imports Sanity**

```bash
grep -rn "@/sanity\|next-sanity\|portabletext\|@sanity" src/ scripts/ *.ts .github/ || echo "no references"
```

Everything listed must be a file about to be deleted. If a file that stays appears here, fix it before going further.

- [ ] **Step 2: Delete the files**

```bash
git rm -r src/sanity src/app/studio src/app/api/draft-mode/enable
git rm sanity.config.ts sanity.cli.ts
git rm scripts/migrate-content.mjs scripts/seed-content.mjs scripts/seed-content.test.mjs
```

- [ ] **Step 3: Remove the dependencies**

```bash
npm uninstall next-sanity sanity @sanity/image-url @portabletext/react @portabletext/to-html
```

- [ ] **Step 4: Remove the studio exclusion from the proxy matcher**

In `src/proxy.ts`, delete the comment about the studio and remove `studio|` from the matcher, so it reads:

```ts
export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|images|brand|profiles|portfolio).*)",
  ],
};
```

- [ ] **Step 5: Remove the Sanity build arguments and environment values**

In `docker-compose.yml` remove the two `NEXT_PUBLIC_SANITY_*` build arguments and
the comment above them. In `Dockerfile` remove the matching two `ARG` lines and
two `ENV` lines. Both files carry the pair; removing it from only one leaves a
build argument that goes nowhere or an environment variable that is never set. On both servers, remove the Sanity lines from `.env`:

```bash
ssh newvps 'for d in /root/kelele_web_next /root/kelele_web_next_staging; do
  sed -i "/^NEXT_PUBLIC_SANITY_\|^SANITY_API_READ_TOKEN\|^SANITY_REVALIDATE_SECRET/d" $d/.env
  echo "$d: $(grep -c SANITY $d/.env || true) sanity lines left"
done'
```

Expected: both report `0`.

Remove the same lines from `.env.local`.

- [ ] **Step 6: Update the staging nginx vhost comment**

The `location = /api/revalidate` block in `/etc/nginx/sites-available/genius-staging.fikia.app` still says the exemption is for Sanity's webhook. Change that comment to name the Directus flow, leave the block itself alone, then `nginx -t` and `nginx -s reload`.

- [ ] **Step 7: Rewrite the two documentation sections**

In `AGENTS.md`, replace the whole `# Content (CMS)` section. It must say: the editor lives at `cms.fikia.app` and `cms-staging.fikia.app` and is no longer part of this app; the three content routes still render per request and why; the build-phase guard now lives in `src/cms/fetch.ts` and must not be deleted; local development reads the staging CMS and must never be pointed at production; Directus is pinned to 11.17.4 because version 12 cannot express a published-only public read; `about_page` has no draft state, so an edit to it is live on save; and rich text is HTML that `src/cms/sanitize.ts` is the only place allowed to trust.

In `README.md`, replace the `## Content (CMS)` section and everything under it down to the end of `### Free plan limits`. Keep the account of the CDN race in "How publishing reaches the live site" as history, marked as history, because it explains why the routes are dynamic and that reason still stands.

- [ ] **Step 8: Run the suite and the real build**

```bash
npm test && npm run build
```

Expected: both pass. The build proves nothing still imports a package that has been uninstalled.

- [ ] **Step 9: Commit and ship**

```bash
git add -A
git commit -m "Remove Sanity"
git checkout develop && git merge --no-ff cms/directus && git push origin develop
```

Verify staging again after the deploy: `/about` and `/blog` still render, and `/studio` now returns a 404.

Then merge to `main` and verify production the same way.

- [ ] **Step 10: Leave the Sanity project alone**

Do not delete the Sanity project or its datasets. They are the last rollback that does not need a code change, and they cost nothing. Ask the user before removing them.

---

## Verification summary

Taken together, the checks above cover:

- An editor role that can change copy and cannot delete a collection or a user (Task 3 Step 5).
- A draft invisible publicly and visible in preview (Task 3 Step 4, Task 12 Step 4).
- A save reaching the live page, with the time recorded (Task 12 and Task 13).
- The About page showing the intro, all 5 FAQ entries and both team members (Task 12 Step 4).
- A blog post appearing at `/blog` and at its own address (Task 12 Step 4).
- Rich text rendering with the same headings, links and spacing (Task 11 Step 6).
- A missing page returning 404 rather than a server error (Task 12 Step 4).
- The site still serving pages with Directus stopped (Task 12 Step 4).
- Other sites on the server unaffected (Task 1 Step 10, Task 2 Step 9).

Not covered by any check in this plan, and worth saying out loud:

- Restoring the Postgres backup. Task 1 writes down how; nobody has done it. A backup nobody has restored is not a backup.
- Load. Two Directus instances take roughly half a gigabyte together, measured on the other project's instance, not on ours.
- An editor pasting from a word processor. The sanitiser is unit tested against markup we wrote, not against what Microsoft Word produces.
