# Staging Environment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up an isolated staging environment at `genius-staging.fikia.app` with its own Firebase project, and make `develop` deploy to it while `main` deploys production.

**Architecture:** One parameterised `Dockerfile` and `docker-compose.yml` serve both environments. Which environment you get is determined solely by the `.env` file sitting next to the compose file in the server directory. `NEXT_PUBLIC_*` values move from an auto-loaded `.env.production` in the build context to explicit Docker build args, so each environment is built against its own Firebase project. GitHub Actions rsyncs to the Contabo host and builds there.

**Tech Stack:** Next.js 16 (standalone output), Firebase (Auth, Firestore, Storage), Docker Compose, nginx, certbot, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-08-04-staging-environment-design.md`

## Global Constraints

- Production is `genius.kelelecollective.org` on `127.0.0.1:8032`, directory `/root/kelele_web_next`, container `kelele-web-next`. It must stay up throughout.
- Staging is `genius-staging.fikia.app` on `127.0.0.1:8035`, directory `/root/kelele_web_next_staging`, container `kelele-web-next-staging`.
- Server is `root@62.169.31.146`. It fronts more than thirty unrelated sites. Use `nginx -s reload`, never `restart`. Never run `docker system prune`, `docker volume prune`, or any volume removal.
- DNS is already provisioned: `genius-staging.fikia.app` A record to `62.169.31.146`, Porkbun record id `571133989`.
- Firebase projects: `kelele-genius` (production), `kelele-genius-staging` (staging).
- Service accounts live in `/root/kelele_web_next_secrets/`, mounted read-only. They are never committed and never enter an image layer.
- Env files are never committed (`.gitignore` covers `.env*`) and never rsynced. Any rsync using `--delete` MUST pass `--exclude='.env'` or it will delete the server's environment file.
- Use file transfers via `rsync`, never `scp`.
- No em dashes or en dashes in any file content, commit message, or comment.
- Never change or rotate an existing credential without asking first.

## Prerequisites (blockers, owned by the user)

- **Firebase project `kelele-genius-staging`** created under the user's Google account, with Email/Password auth enabled, Firestore, and Storage. Task 2 covers this and cannot start without the user.
- **Basic auth username and password** for the staging wall. Task 6 needs it.

---

### Task 1: Bring Firebase rules and indexes into the repo

Rules currently live only in the Firebase console. Staging cannot be provisioned reproducibly, and cannot be trusted to match production, until they are in git.

**Files:**
- Create: `firebase.json`
- Create: `.firebaserc`
- Create: `firestore.rules`
- Create: `firestore.indexes.json`
- Create: `storage.rules`

**Interfaces:**
- Produces: a `firebase deploy --only firestore:rules,firestore:indexes,storage --project <alias>` path used by Task 2 to provision staging and to keep both projects in sync afterwards.

- [ ] **Step 1: Confirm the Firebase CLI is available and authenticated**

Run:
```bash
npx firebase-tools --version
npx firebase-tools login:list
```
Expected: a version number, and an account listed. If no account is listed, run `npx firebase-tools login` and complete the browser flow. Stop and ask the user if the account shown is not theirs.

- [ ] **Step 2: Confirm which projects the account can see**

Run: `npx firebase-tools projects:list`
Expected: `kelele-genius` appears. Note whether `kelele-genius-staging` exists yet. It does not need to yet.

- [ ] **Step 3: Write `.firebaserc` with both aliases**

```json
{
  "projects": {
    "default": "kelele-genius",
    "prod": "kelele-genius",
    "staging": "kelele-genius-staging"
  }
}
```

- [ ] **Step 4: Write `firebase.json`**

```json
{
  "firestore": {
    "rules": "firestore.rules",
    "indexes": "firestore.indexes.json"
  },
  "storage": {
    "rules": "storage.rules"
  }
}
```

- [ ] **Step 5: Export production Firestore indexes**

Run: `npx firebase-tools firestore:indexes --project prod > firestore.indexes.json`
Expected: valid JSON containing `indexes` and `fieldOverrides` keys. If the project has no composite indexes yet the arrays will be empty, which is fine and still correct to commit.

Verify: `python3 -c "import json;d=json.load(open('firestore.indexes.json'));print(sorted(d.keys()))"`
Expected: `['fieldOverrides', 'indexes']`

- [ ] **Step 6: Copy production Firestore rules into `firestore.rules`**

There is no CLI command that downloads live rules. Open the Firebase console for `kelele-genius`, go to Firestore Database, Rules tab, and copy the published ruleset verbatim into `firestore.rules`.

Do not paraphrase, tidy, or "improve" the rules. A rewritten ruleset deployed to production later would silently change enforcement. Copy exactly.

Sanity check that it is not the default open ruleset. If the file you copied contains `allow read, write: if true;` or an `allow read, write` guarded only by a timestamp, stop and tell the user their production database is world writable before continuing.

- [ ] **Step 7: Copy production Storage rules into `storage.rules`**

Same process, from the console Storage section, Rules tab. Copy verbatim.

- [ ] **Step 8: Verify the rules files parse by dry running a deploy against production**

Run: `npx firebase-tools deploy --only firestore:rules,storage --project prod --dry-run`
Expected: compiles and reports success without publishing. If the CLI in use does not support `--dry-run`, skip publishing entirely and rely on Task 2 Step 5, which deploys these same files to staging first. Do not publish to production to test them.

- [ ] **Step 9: Confirm the ignore rules still exclude secrets**

Run: `git status --porcelain --untracked-files=all | grep -E '\.env|sa\.json' || echo "no env or service account files staged"`
Expected: `no env or service account files staged`

- [ ] **Step 10: Commit**

```bash
git add firebase.json .firebaserc firestore.rules firestore.indexes.json storage.rules
git commit -m "Add Firebase rules and indexes as versioned config"
```

---

### Task 2: Create and provision the staging Firebase project

**Files:**
- Modify: none in the repo. This task produces cloud state and one file on the server.

**Interfaces:**
- Consumes: `firebase.json`, `.firebaserc`, rules and index files from Task 1.
- Produces: Firebase project `kelele-genius-staging`, its web app config values (used as build args in Tasks 4 and 5), and `/root/kelele_web_next_secrets/kelele-genius-staging-sa.json` on the server.

- [ ] **Step 1: Create the project**

This needs the user's Google account. Either ask the user to create `kelele-genius-staging` in the Firebase console, or run:

```bash
npx firebase-tools projects:create kelele-genius-staging --display-name "Kelele Genius Staging"
```

Expected: project created. If billing or quota blocks creation, stop and report it to the user rather than falling back to the production project.

- [ ] **Step 2: Enable the services the app actually uses**

In the console for `kelele-genius-staging`:
- Authentication: enable the Email/Password provider. That is the only provider the code uses (`createUserWithEmailAndPassword` and `signInWithEmailAndPassword` in `src/`). Do not enable others.
- Firestore Database: create in the same region as production.
- Storage: create the default bucket.

Verify: `npx firebase-tools projects:list` shows the project, and the console shows Firestore and Storage provisioned.

- [ ] **Step 3: Register a web app and capture its config**

```bash
npx firebase-tools apps:create WEB "kelele-genius-staging-web" --project staging
npx firebase-tools apps:sdkconfig WEB --project staging
```

Expected: JSON containing `apiKey`, `appId`, `messagingSenderId`, `projectId`, `authDomain`, `storageBucket`.

Save these values somewhere outside the repo for Tasks 4 and 5. They are not secret (they ship in the client bundle) but they do not belong in git either, since `.gitignore` excludes all env files by design.

- [ ] **Step 4: Create and download a service account key**

In the console: Project Settings, Service Accounts, Generate new private key. Save it locally as `kelele-genius-staging-sa.json` outside the repo directory.

- [ ] **Step 5: Deploy the Task 1 rules and indexes to staging**

Run:
```bash
npx firebase-tools deploy --only firestore:rules,firestore:indexes,storage --project staging
```
Expected: success. This is the first real proof the Task 1 files are valid, since they are being published for the first time to a project where a mistake costs nothing.

- [ ] **Step 6: Upload the service account to the server**

```bash
rsync -av --chmod=600 /path/to/kelele-genius-staging-sa.json \
  root@62.169.31.146:/root/kelele_web_next_secrets/kelele-genius-staging-sa.json
```

Verify:
```bash
ssh root@62.169.31.146 'ls -l /root/kelele_web_next_secrets/'
```
Expected: both `kelele-genius-sa.json` and `kelele-genius-staging-sa.json` present, mode `-rw-------`.

- [ ] **Step 7: Confirm the two projects are distinct**

```bash
ssh root@62.169.31.146 'python3 -c "import json;print(json.load(open(\"/root/kelele_web_next_secrets/kelele-genius-staging-sa.json\"))[\"project_id\"])"'
```
Expected: `kelele-genius-staging`. If it prints `kelele-genius` the wrong key was uploaded, and staging would write to production. Stop and re-download.

- [ ] **Step 8: Delete the local copy of the key**

```bash
rm /path/to/kelele-genius-staging-sa.json
```

Nothing to commit in this task.

---

### Task 3: Move `NEXT_PUBLIC_*` from build-context env files to explicit build args

Today `.dockerignore` excludes `.env.local` but not `.env.production`, so `COPY . .` puts it in the build context, `next build` auto-loads it because `NODE_ENV=production`, and the values are both inlined into the bundle and baked into an image layer. That makes it impossible to build the same source against two Firebase projects.

**Files:**
- Modify: `.dockerignore`
- Modify: `Dockerfile`

**Interfaces:**
- Produces: build args `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_APP_ID`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`, `NEXT_PUBLIC_COMING_SOON`. Task 4 wires these through compose.

- [ ] **Step 1: Write the failing test**

Create a throwaway check that the current Dockerfile silently accepts a missing Firebase project id. Run:

```bash
docker build --target builder -t kelele-argcheck:test . 2>&1 | tail -5
```

Expected today: the build SUCCEEDS, because it picks up `.env.production` from the build context. That success is the bug. A build with no Firebase configuration supplied should fail loudly, not produce a bundle wired to whatever env file happened to be lying around.

- [ ] **Step 2: Exclude all env files from the build context**

Edit `.dockerignore`, replacing the two env lines:

```
.env.local
.env*.local
```

with:

```
.env
.env.*
```

Keep every other line unchanged.

- [ ] **Step 3: Declare build args and fail loudly when they are empty**

Edit `Dockerfile`. Replace the builder stage with:

```dockerfile
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG NEXT_PUBLIC_FIREBASE_API_KEY
ARG NEXT_PUBLIC_FIREBASE_APP_ID
ARG NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
ARG NEXT_PUBLIC_FIREBASE_PROJECT_ID
ARG NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
ARG NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
ARG NEXT_PUBLIC_COMING_SOON=false

ENV NEXT_PUBLIC_FIREBASE_API_KEY=$NEXT_PUBLIC_FIREBASE_API_KEY
ENV NEXT_PUBLIC_FIREBASE_APP_ID=$NEXT_PUBLIC_FIREBASE_APP_ID
ENV NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=$NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
ENV NEXT_PUBLIC_FIREBASE_PROJECT_ID=$NEXT_PUBLIC_FIREBASE_PROJECT_ID
ENV NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=$NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
ENV NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=$NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
ENV NEXT_PUBLIC_COMING_SOON=$NEXT_PUBLIC_COMING_SOON
ENV NEXT_TELEMETRY_DISABLED=1

# These values are inlined into the client bundle at build time. An empty one
# produces a bundle that cannot reach Firebase, and the failure would only
# surface in the browser, so refuse to build instead.
RUN for v in NEXT_PUBLIC_FIREBASE_API_KEY NEXT_PUBLIC_FIREBASE_APP_ID \
             NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID NEXT_PUBLIC_FIREBASE_PROJECT_ID \
             NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET; do \
      eval "val=\$$v"; \
      if [ -z "$val" ]; then echo "ERROR: build arg $v is empty"; exit 1; fi; \
    done

RUN npm run build
```

Leave the `base`, `deps` and `runner` stages exactly as they are.

- [ ] **Step 4: Run the test again to verify it now fails correctly**

```bash
docker build --target builder -t kelele-argcheck:test . 2>&1 | tail -5
```
Expected: FAIL with `ERROR: build arg NEXT_PUBLIC_FIREBASE_API_KEY is empty`.

- [ ] **Step 5: Verify a build with args supplied succeeds**

Using the production values from your local `.env.production`:

```bash
set -a; . ./.env.production; set +a
docker build --target builder -t kelele-argcheck:test \
  --build-arg NEXT_PUBLIC_FIREBASE_API_KEY="$NEXT_PUBLIC_FIREBASE_API_KEY" \
  --build-arg NEXT_PUBLIC_FIREBASE_APP_ID="$NEXT_PUBLIC_FIREBASE_APP_ID" \
  --build-arg NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID="$NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID" \
  --build-arg NEXT_PUBLIC_FIREBASE_PROJECT_ID="$NEXT_PUBLIC_FIREBASE_PROJECT_ID" \
  --build-arg NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="$NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN" \
  --build-arg NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET="$NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET" \
  --build-arg NEXT_PUBLIC_COMING_SOON=false .
```
Expected: PASS. This is `npm run build`, the project's real build command, running exactly as the deploy runs it.

- [ ] **Step 6: Verify no env file is in the image layers**

```bash
docker run --rm --entrypoint sh kelele-argcheck:test -c 'ls -a /app | grep -E "^\.env" || echo "no env files in image"'
```
Expected: `no env files in image`

- [ ] **Step 7: Clean up the test image**

```bash
docker image rm kelele-argcheck:test
```

- [ ] **Step 8: Commit**

```bash
git add Dockerfile .dockerignore
git commit -m "Pass public Firebase config as build args instead of env file"
```

---

### Task 4: Parameterise `docker-compose.yml` for both environments

**Files:**
- Modify: `docker-compose.yml`
- Modify: `.env.example`

**Interfaces:**
- Consumes: the build args from Task 3.
- Produces: the env-file contract used by Tasks 5 and 7: `CONTAINER_NAME`, `IMAGE_NAME`, `APP_PORT`, `FIREBASE_SA_HOST_PATH`, plus all `NEXT_PUBLIC_*` values.

- [ ] **Step 1: Write the failing test**

```bash
docker compose config >/dev/null 2>&1 && echo "resolved" || echo "failed to resolve"
```
Expected today: `resolved`, because nothing is parameterised yet. After Step 2 this same command must fail when no env file is present, proving the file genuinely depends on one.

- [ ] **Step 2: Replace `docker-compose.yml`**

```yaml
# One compose file serves production and staging. The environment is decided
# entirely by the .env file sitting next to this one:
#   /root/kelele_web_next          -> production  (port 8032)
#   /root/kelele_web_next_staging  -> staging     (port 8035)
# Compose auto-loads .env for substitution and derives the project name from
# the directory, so a bare `docker compose up -d` in either directory is correct.
services:
  web:
    build:
      context: .
      args:
        NEXT_PUBLIC_FIREBASE_API_KEY: ${NEXT_PUBLIC_FIREBASE_API_KEY:?set in .env}
        NEXT_PUBLIC_FIREBASE_APP_ID: ${NEXT_PUBLIC_FIREBASE_APP_ID:?set in .env}
        NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: ${NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID:?set in .env}
        NEXT_PUBLIC_FIREBASE_PROJECT_ID: ${NEXT_PUBLIC_FIREBASE_PROJECT_ID:?set in .env}
        NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: ${NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN:?set in .env}
        NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: ${NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET:?set in .env}
        NEXT_PUBLIC_COMING_SOON: ${NEXT_PUBLIC_COMING_SOON:-false}
    image: ${IMAGE_NAME:?set in .env}
    container_name: ${CONTAINER_NAME:?set in .env}
    restart: unless-stopped
    ports:
      - "127.0.0.1:${APP_PORT:?set in .env}:3000"
    env_file:
      - .env
    environment:
      - NODE_ENV=production
      - FIREBASE_SERVICE_ACCOUNT_PATH=/secrets/sa.json
    volumes:
      - ${FIREBASE_SA_HOST_PATH:?set in .env}:/secrets/sa.json:ro
```

- [ ] **Step 3: Run the test to verify it fails without an env file**

```bash
docker compose config 2>&1 | head -3
```
Expected: an error. Two things are now missing: the `.env` file named by `env_file:`, and every `:?`-guarded substitution. Either one stops the deploy, which is the point. A missing value must never resolve to an empty string and start a container on the wrong port against the wrong Firebase project.

- [ ] **Step 4: Add the deployment keys to your local `.env.production`**

Append to `.env.production` (gitignored, stays local):

```
CONTAINER_NAME=kelele-web-next
IMAGE_NAME=kelele-web-next:latest
APP_PORT=8032
FIREBASE_SA_HOST_PATH=/root/kelele_web_next_secrets/kelele-genius-sa.json
```

- [ ] **Step 5: Verify it resolves with a real env file**

Compose resolves `env_file: .env` relative to the compose file, so the check needs a real `.env` beside it. Create one, verify, then remove it. Do not leave it in place: Next.js also loads `.env` during `npm run dev`, at lower priority than `.env.local`, so a lingering copy of production values could silently fill in any key missing from `.env.local` and point local development at production.

```bash
cp .env.production .env
docker compose config | grep -E 'container_name|8032|image:|kelele-genius'
rm .env
```
Expected: `container_name: kelele-web-next`, a ports entry containing `127.0.0.1:8032`, `image: kelele-web-next:latest`, and project id `kelele-genius`.

Confirm the cleanup actually happened:
```bash
ls .env 2>/dev/null && echo "WARNING: .env still present, remove it" || echo "clean"
```
Expected: `clean`

Note the container name is deliberately unchanged from what production runs today, so migrating production causes no rename and no extra downtime.

- [ ] **Step 6: Update `.env.example` to document the full contract**

```
# Which Firebase project this environment talks to.
#   production -> kelele-genius
#   staging    -> kelele-genius-staging
# These are inlined into the client bundle at build time. Changing one
# requires a rebuild, not just a restart.
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=

# Build-time flag. true redirects everything to /coming-soon.
NEXT_PUBLIC_COMING_SOON=false

# Absolute path to the Firebase service account JSON (server-only).
# Used for local development only. In Docker the file is mounted at
# /secrets/sa.json and this value is set by docker-compose.yml.
FIREBASE_SERVICE_ACCOUNT_PATH=

# Deployment identity. Only needed in the server-side .env, not locally.
#   production: kelele-web-next / 8032 / kelele-genius-sa.json
#   staging:    kelele-web-next-staging / 8035 / kelele-genius-staging-sa.json
CONTAINER_NAME=
IMAGE_NAME=
APP_PORT=
FIREBASE_SA_HOST_PATH=
```

- [ ] **Step 7: Commit**

```bash
git add docker-compose.yml .env.example
git commit -m "Parameterise compose file so one config serves both environments"
```

---

### Task 5: Bring staging up on the server by hand

Prove the environment works manually before automating it. If CI is the first thing that ever runs this, a failure could be in the workflow or in the compose config and you will not know which.

**Files:**
- Create on server: `/root/kelele_web_next_staging/` (rsynced working tree)
- Create on server: `/root/kelele_web_next_staging/.env`

**Interfaces:**
- Consumes: Task 2 staging Firebase config values and service account, Task 3 Dockerfile, Task 4 compose file.
- Produces: a running container on `127.0.0.1:8035`.

- [ ] **Step 1: Write the failing test**

```bash
ssh root@62.169.31.146 'curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8035/'
```
Expected: `000` (connection refused). Nothing is listening yet.

- [ ] **Step 2: Create the staging directory and rsync the working tree**

```bash
ssh root@62.169.31.146 'mkdir -p /root/kelele_web_next_staging'
rsync -az --delete \
  --exclude='.env' --exclude='.env.*' --exclude='node_modules' \
  --exclude='.next' --exclude='.git' --exclude='tsconfig.tsbuildinfo' \
  ./ root@62.169.31.146:/root/kelele_web_next_staging/
```

- [ ] **Step 3: Write the staging `.env` on the server**

Substitute the real values captured in Task 2 Step 3.

```bash
ssh root@62.169.31.146 'cat > /root/kelele_web_next_staging/.env <<EOF
NEXT_PUBLIC_FIREBASE_API_KEY=<staging apiKey>
NEXT_PUBLIC_FIREBASE_APP_ID=<staging appId>
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=<staging messagingSenderId>
NEXT_PUBLIC_FIREBASE_PROJECT_ID=kelele-genius-staging
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=kelele-genius-staging.firebaseapp.com
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=<staging storageBucket>
NEXT_PUBLIC_COMING_SOON=false
CONTAINER_NAME=kelele-web-next-staging
IMAGE_NAME=kelele-web-next-staging:latest
APP_PORT=8035
FIREBASE_SA_HOST_PATH=/root/kelele_web_next_secrets/kelele-genius-staging-sa.json
EOF
chmod 600 /root/kelele_web_next_staging/.env'
```

`NEXT_PUBLIC_COMING_SOON=false` is deliberate: staging testers see the real application regardless of what production is showing.

- [ ] **Step 4: Confirm compose resolves to staging, not production**

```bash
ssh root@62.169.31.146 'cd /root/kelele_web_next_staging && docker compose config | grep -E "container_name|8035|kelele-genius-staging"'
```
Expected: `container_name: kelele-web-next-staging`, a ports entry with `127.0.0.1:8035`, and the staging project id and service account path.

If any line mentions `8032` or `kelele-genius-sa.json`, stop. The wrong env file is in place and starting it would collide with production.

- [ ] **Step 5: Build and start**

```bash
ssh root@62.169.31.146 'cd /root/kelele_web_next_staging && docker compose up -d --build'
```

- [ ] **Step 6: Run the test to verify it now passes**

```bash
ssh root@62.169.31.146 'curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8035/'
```
Expected: `200`

- [ ] **Step 7: Verify production is untouched**

```bash
ssh root@62.169.31.146 'docker ps --format "{{.Names}}\t{{.Ports}}" | grep kelele'
curl -s -o /dev/null -w "%{http_code}\n" https://genius.kelelecollective.org/
```
Expected: both containers listed on their own ports, and `200` from production.

- [ ] **Step 8: Verify the running container has the staging service account**

```bash
ssh root@62.169.31.146 'docker exec kelele-web-next-staging printenv FIREBASE_SERVICE_ACCOUNT_PATH; docker exec kelele-web-next-staging sh -c "grep -o \"kelele-genius[a-z-]*\" /secrets/sa.json | head -1"'
```
Expected: `/secrets/sa.json` and `kelele-genius-staging`.

If it prints `kelele-genius`, staging is wired to the production database. Stop and fix before going further.

Nothing to commit in this task.

---

### Task 6: nginx vhost, TLS, and the basic auth wall

**Files:**
- Create on server: `/etc/nginx/sites-available/genius-staging.fikia.app` and a symlink in `sites-enabled`
- Create on server: `/etc/nginx/.htpasswd-genius-staging`

**Interfaces:**
- Consumes: the container on `127.0.0.1:8035` from Task 5.
- Produces: `https://genius-staging.fikia.app` answering 401 unauthenticated and 200 authenticated. Task 7's health check depends on the 401.

**Blocker:** needs the basic auth username and password from the user.

- [ ] **Step 1: Write the failing test**

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://genius-staging.fikia.app/
```
Expected: a Porkbun parking response or a connection failure, not the app. DNS already resolves to the server but no vhost claims the name.

- [ ] **Step 2: Confirm DNS resolves to this server before touching certbot**

```bash
dig +short genius-staging.fikia.app
```
Expected: `62.169.31.146`. An HTTP-01 challenge cannot succeed otherwise, and a failed certbot run leaves a half-written vhost.

- [ ] **Step 3: Create the plain HTTP vhost, no auth yet**

Certbot needs an unauthenticated path to answer its challenge, so obtain the certificate first and add the wall afterwards.

```bash
ssh root@62.169.31.146 'cat > /etc/nginx/sites-available/genius-staging.fikia.app <<EOF
# Staging for the Kelele Genius Next.js app. Proxies to the staging container
# on 127.0.0.1:8035. Production is genius.kelelecollective.org on 8032.
# Add only this file; reload (never restart) the shared nginx.
server {
    listen 80;
    listen [::]:80;
    server_name genius-staging.fikia.app;

    access_log /var/log/nginx/genius-staging.access.log;
    error_log  /var/log/nginx/genius-staging.error.log;

    location / {
        proxy_pass http://127.0.0.1:8035;
        proxy_http_version 1.1;
        proxy_set_header Upgrade           \$http_upgrade;
        proxy_set_header Connection        "upgrade";
        proxy_set_header Host              \$host;
        proxy_set_header X-Real-IP         \$remote_addr;
        proxy_set_header X-Forwarded-For   \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 280s;
        proxy_send_timeout 280s;
    }
}
EOF
ln -sf /etc/nginx/sites-available/genius-staging.fikia.app /etc/nginx/sites-enabled/genius-staging.fikia.app
nginx -t'
```
Expected: `syntax is ok` and `test is successful`. If the test fails, do not reload. Fix the file first.

- [ ] **Step 4: Reload nginx, never restart**

```bash
ssh root@62.169.31.146 'nginx -s reload'
```

This host fronts more than thirty unrelated sites. A restart would drop all of them.

- [ ] **Step 5: Verify the proxy works over plain HTTP**

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://genius-staging.fikia.app/
```
Expected: `200`

- [ ] **Step 6: Issue the certificate**

```bash
ssh root@62.169.31.146 'certbot --nginx -d genius-staging.fikia.app --non-interactive --agree-tos --redirect -m zen314ltd@gmail.com'
```
Expected: certificate issued, and certbot rewrites the vhost with a 443 block and an HTTP redirect.

- [ ] **Step 7: Verify TLS**

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://genius-staging.fikia.app/
```
Expected: `200`

- [ ] **Step 8: Create the password file**

Ask the user for the username and password. `htpasswd` is not installed on this host and adding packages to a shared server for one site is not worth it, so generate the hash with openssl.

```bash
ssh root@62.169.31.146 'printf "%s:%s\n" "<username>" "$(openssl passwd -apr1 "<password>")" > /etc/nginx/.htpasswd-genius-staging && chmod 640 /etc/nginx/.htpasswd-genius-staging && chown root:www-data /etc/nginx/.htpasswd-genius-staging'
```

- [ ] **Step 9: Add the auth wall, noindex header, and robots.txt**

Insert these three blocks inside the 443 `server { }` block certbot created, above the existing `location / {`:

```nginx
    # Keep this environment out of search results even if someone shares a
    # logged-in link.
    add_header X-Robots-Tag "noindex, nofollow, noarchive" always;

    # Readable without credentials, otherwise crawlers only ever see a 401
    # and the file may as well not exist.
    location = /robots.txt {
        auth_basic off;
        add_header Content-Type text/plain;
        return 200 "User-agent: *\nDisallow: /\n";
    }

    # Certificate renewal must not be blocked by the password wall.
    location ^~ /.well-known/acme-challenge/ {
        auth_basic off;
        root /var/www/html;
    }
```

And add these two lines inside the existing `location / {` block:

```nginx
        auth_basic "Kelele Genius staging";
        auth_basic_user_file /etc/nginx/.htpasswd-genius-staging;
```

Then:
```bash
ssh root@62.169.31.146 'nginx -t && nginx -s reload'
```
Expected: `test is successful`, then a clean reload.

- [ ] **Step 10: Verify the wall actually enforces**

Code presence is not evidence of enforcement. Test all four behaviours:

```bash
echo "unauthenticated:  $(curl -s -o /dev/null -w '%{http_code}' https://genius-staging.fikia.app/)"
echo "wrong password:   $(curl -s -o /dev/null -w '%{http_code}' -u '<username>:wrongpass' https://genius-staging.fikia.app/)"
echo "authenticated:    $(curl -s -o /dev/null -w '%{http_code}' -u '<username>:<password>' https://genius-staging.fikia.app/)"
echo "robots:           $(curl -s https://genius-staging.fikia.app/robots.txt)"
curl -sI https://genius-staging.fikia.app/ | grep -i x-robots-tag
```
Expected: `401`, `401`, `200`, the disallow-all body, and the `X-Robots-Tag` header.

- [ ] **Step 11: Verify the shared host is unharmed**

```bash
for h in genius.kelelecollective.org wanji.fikia.app mwh.fikia.app 3dtavern.io; do
  echo "$h -> $(curl -s -o /dev/null -w '%{http_code}' https://$h/)"
done
```
Expected: every site answering as it did before. The nginx reload touched shared config and this is the check that it did no harm.

Nothing to commit in this task.

---

### Task 7: GitHub Actions deploy workflows

**Files:**
- Create: `.github/workflows/deploy-staging.yml`
- Create: `.github/workflows/deploy-production.yml`

**Interfaces:**
- Consumes: the server directories and env files from Tasks 5 and 8, the auth wall from Task 6.
- Produces: `develop` deploys staging, `main` deploys production.

- [ ] **Step 1: Generate a dedicated deploy keypair**

```bash
ssh-keygen -t ed25519 -N "" -C "github-actions-kelele-genius" -f /tmp/kelele_deploy_key
```

Use a dedicated key so it can be revoked without affecting your own access.

- [ ] **Step 2: Install the public key on the server**

```bash
ssh root@62.169.31.146 "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys" < /tmp/kelele_deploy_key.pub
```

Verify:
```bash
ssh -i /tmp/kelele_deploy_key -o IdentitiesOnly=yes root@62.169.31.146 'echo deploy key works'
```
Expected: `deploy key works`

- [ ] **Step 3: Add the GitHub secrets**

```bash
gh secret set DEPLOY_SSH_KEY --repo salmonswan/kelele-genius < /tmp/kelele_deploy_key
gh secret set DEPLOY_HOST --repo salmonswan/kelele-genius --body "62.169.31.146"
```

Verify: `gh secret list --repo salmonswan/kelele-genius`
Expected: both listed.

- [ ] **Step 4: Delete the local private key**

```bash
rm /tmp/kelele_deploy_key /tmp/kelele_deploy_key.pub
```

- [ ] **Step 5: Write the staging workflow**

Create `.github/workflows/deploy-staging.yml`:

```yaml
name: Deploy staging

on:
  push:
    branches: [develop]
  workflow_dispatch:

concurrency:
  group: deploy-staging
  cancel-in-progress: false

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Configure SSH
        run: |
          mkdir -p ~/.ssh
          echo "${{ secrets.DEPLOY_SSH_KEY }}" > ~/.ssh/deploy_key
          chmod 600 ~/.ssh/deploy_key
          ssh-keyscan -H "${{ secrets.DEPLOY_HOST }}" >> ~/.ssh/known_hosts

      # --exclude='.env' is load bearing. Without it, --delete removes the
      # server's environment file and the next build has no Firebase config.
      - name: Sync source to server
        run: |
          rsync -az --delete \
            -e "ssh -i ~/.ssh/deploy_key -o IdentitiesOnly=yes" \
            --exclude='.env' --exclude='.env.*' \
            --exclude='node_modules' --exclude='.next' --exclude='.git' \
            --exclude='tsconfig.tsbuildinfo' \
            ./ root@${{ secrets.DEPLOY_HOST }}:/root/kelele_web_next_staging/

      - name: Build and restart
        run: |
          ssh -i ~/.ssh/deploy_key -o IdentitiesOnly=yes root@${{ secrets.DEPLOY_HOST }} \
            'cd /root/kelele_web_next_staging && docker compose up -d --build'

      - name: Verify container responds
        run: |
          code=$(ssh -i ~/.ssh/deploy_key -o IdentitiesOnly=yes root@${{ secrets.DEPLOY_HOST }} \
            'curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8035/')
          echo "container returned $code"
          test "$code" = "200"

      # 401 proves nginx, TLS and the auth wall are all alive, without
      # putting the staging password in GitHub secrets.
      - name: Verify public endpoint is gated
        run: |
          code=$(curl -s -o /dev/null -w "%{http_code}" https://genius-staging.fikia.app/)
          echo "public endpoint returned $code"
          test "$code" = "401"
```

- [ ] **Step 6: Write the production workflow**

Create `.github/workflows/deploy-production.yml`. Same shape, different target and a 200 expectation since production has no auth wall:

```yaml
name: Deploy production

on:
  push:
    branches: [main]
  workflow_dispatch:

concurrency:
  group: deploy-production
  cancel-in-progress: false

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Configure SSH
        run: |
          mkdir -p ~/.ssh
          echo "${{ secrets.DEPLOY_SSH_KEY }}" > ~/.ssh/deploy_key
          chmod 600 ~/.ssh/deploy_key
          ssh-keyscan -H "${{ secrets.DEPLOY_HOST }}" >> ~/.ssh/known_hosts

      # --exclude='.env' is load bearing. Without it, --delete removes the
      # server's environment file and the next build has no Firebase config.
      - name: Sync source to server
        run: |
          rsync -az --delete \
            -e "ssh -i ~/.ssh/deploy_key -o IdentitiesOnly=yes" \
            --exclude='.env' --exclude='.env.*' \
            --exclude='node_modules' --exclude='.next' --exclude='.git' \
            --exclude='tsconfig.tsbuildinfo' \
            ./ root@${{ secrets.DEPLOY_HOST }}:/root/kelele_web_next/

      - name: Build and restart
        run: |
          ssh -i ~/.ssh/deploy_key -o IdentitiesOnly=yes root@${{ secrets.DEPLOY_HOST }} \
            'cd /root/kelele_web_next && docker compose up -d --build'

      - name: Verify production responds
        run: |
          code=$(curl -s -o /dev/null -w "%{http_code}" https://genius.kelelecollective.org/)
          echo "production returned $code"
          test "$code" = "200"
```

- [ ] **Step 7: Create the develop branch and commit the workflows there**

```bash
git checkout -b develop
git add .github/workflows/deploy-staging.yml .github/workflows/deploy-production.yml
git commit -m "Add staging and production deploy workflows"
git push -u origin develop
```

Commit to `develop`, not `main`. A workflow file only fires from the branch it
exists on, so this push exercises the staging workflow while the production
workflow stays dormant until `develop` merges into `main` in Task 10. By then
Task 8 will have created production's `.env`.

Pushing these files to `main` now would fire a production deploy against a
directory that still has no `.env`, which fails at compose substitution.
Production would keep running, but it is a pointless red build.

- [ ] **Step 8: Verify the staging workflow runs end to end**

```bash
git checkout develop
git commit --allow-empty -m "Trigger staging deploy"
git push
gh run watch --repo salmonswan/kelele-genius
```
Expected: the staging workflow completes green, including both verification steps.

---

### Task 8: Migrate production to the new env contract

Production currently reads `.env.production` from its directory. The new compose file reads `.env`. This task must complete before the first production workflow run, or the deploy fails at compose substitution.

**Files:**
- Create on server: `/root/kelele_web_next/.env`
- Delete on server: `/root/kelele_web_next/.env.production`

**Interfaces:**
- Consumes: the compose contract from Task 4.

- [ ] **Step 1: Write the failing test**

```bash
ssh root@62.169.31.146 'cd /root/kelele_web_next && ls .env 2>/dev/null || echo "no .env present"'
```
Expected: `no .env present`

- [ ] **Step 2: Build the new `.env` from the existing production values**

```bash
ssh root@62.169.31.146 'cd /root/kelele_web_next && cp .env.production .env && cat >> .env <<EOF
CONTAINER_NAME=kelele-web-next
IMAGE_NAME=kelele-web-next:latest
APP_PORT=8032
FIREBASE_SA_HOST_PATH=/root/kelele_web_next_secrets/kelele-genius-sa.json
EOF
chmod 600 .env'
```

Copying the existing file rather than retyping the values means production keeps the exact Firebase configuration it is running now.

- [ ] **Step 3: Confirm the production values did not change**

```bash
ssh root@62.169.31.146 'cd /root/kelele_web_next && grep NEXT_PUBLIC_FIREBASE_PROJECT_ID .env'
```
Expected: `kelele-genius`. Not `kelele-genius-staging`.

- [ ] **Step 4: Remove the superseded file**

`.env.production` is excluded from the workflow rsync, so it would linger forever otherwise, and a stale second env file next to a compose file is exactly the kind of ambiguity that causes a wrong-config deploy later.

```bash
ssh root@62.169.31.146 'rm /root/kelele_web_next/.env.production'
```

- [ ] **Step 5: Sync the new Dockerfile and compose file to production**

```bash
rsync -az --delete \
  --exclude='.env' --exclude='.env.*' --exclude='node_modules' \
  --exclude='.next' --exclude='.git' --exclude='tsconfig.tsbuildinfo' \
  ./ root@62.169.31.146:/root/kelele_web_next/
```

- [ ] **Step 6: Confirm compose resolves to production**

```bash
ssh root@62.169.31.146 'cd /root/kelele_web_next && docker compose config | grep -E "container_name|8032|kelele-genius"'
```
Expected: `container_name: kelele-web-next`, port `127.0.0.1:8032`, project id `kelele-genius`, and the production service account path. No mention of `8035` or `staging`.

- [ ] **Step 7: Rebuild and restart production**

```bash
ssh root@62.169.31.146 'cd /root/kelele_web_next && docker compose up -d --build'
```

- [ ] **Step 8: Run the test to verify production still serves**

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://genius.kelelecollective.org/
ssh root@62.169.31.146 'docker ps --format "{{.Names}}\t{{.Status}}" | grep kelele'
```
Expected: `200`, and both containers `Up`.

- [ ] **Step 9: Confirm production is still on the production Firebase project**

```bash
ssh root@62.169.31.146 'docker exec kelele-web-next sh -c "grep -o \"kelele-genius[a-z-]*\" /secrets/sa.json | head -1"'
curl -s https://genius.kelelecollective.org/ | grep -o 'kelele-genius[a-z-]*' | sort -u
```
Expected: `kelele-genius` from both, with no `-staging` suffix anywhere. The second command reads the inlined config out of the served HTML, which is the only way to confirm the client bundle was built against the right project.

Nothing to commit in this task.

---

### Task 9: Repoint local development at staging, and document the environments

**Files:**
- Modify: `.env.local` (local only, gitignored)
- Modify: `README.md`
- Modify: `AGENTS.md`

**Interfaces:**
- Consumes: staging Firebase config from Task 2.

- [ ] **Step 1: Write the failing test**

```bash
grep NEXT_PUBLIC_FIREBASE_PROJECT_ID .env.local
```
Expected: `kelele-genius`. Every local signup, seeded test user and image upload currently lands in production.

- [ ] **Step 2: Repoint `.env.local` at staging**

Replace the six `NEXT_PUBLIC_FIREBASE_*` values with the staging ones from Task 2 Step 3, and point `FIREBASE_SERVICE_ACCOUNT_PATH` at a local copy of the staging service account key.

- [ ] **Step 3: Run the test to verify it now passes**

```bash
grep NEXT_PUBLIC_FIREBASE_PROJECT_ID .env.local
```
Expected: `kelele-genius-staging`

- [ ] **Step 4: Verify local dev actually talks to staging**

```bash
npm run dev
```
Then open http://localhost:3000, create an account through the signup form, and check the Firebase console.

Expected: the new user appears under `kelele-genius-staging` Authentication, and `kelele-genius` gains no users. This is the check that matters most in the whole plan. Do it by looking at both consoles, not by assuming.

- [ ] **Step 5: Document the environments in `README.md`**

Replace the create-next-app boilerplate deployment section with:

```markdown
## Environments

| | URL | branch | Firebase project | server directory | port |
|---|---|---|---|---|---|
| production | https://genius.kelelecollective.org | `main` | `kelele-genius` | `/root/kelele_web_next` | 8032 |
| staging | https://genius-staging.fikia.app | `develop` | `kelele-genius-staging` | `/root/kelele_web_next_staging` | 8035 |
| local | http://localhost:3000 | any | `kelele-genius-staging` | n/a | 3000 |

Staging is behind HTTP basic auth. Ask Solomon for the credentials.

Local development points at the staging Firebase project. Nothing you do
locally can reach production data, and it should stay that way.

### Deploying

Push to `develop` to deploy staging. Merge `develop` into `main` to deploy
production. Both run through GitHub Actions, which rsyncs to the server and
runs `docker compose up -d --build` there.

To deploy by hand, ssh to the server, cd to the environment's directory and
run `docker compose up -d --build`. The `.env` file in that directory is what
makes it that environment, so there are no flags to remember and no way to
aim one environment's config at the other's containers.

`NEXT_PUBLIC_*` values are inlined into the client bundle at build time.
Changing one requires a rebuild, not a restart.

### Firebase rules

`firestore.rules`, `firestore.indexes.json` and `storage.rules` in this repo
are the source of truth for both projects. Deploy with:

    npx firebase-tools deploy --only firestore:rules,firestore:indexes,storage --project staging
    npx firebase-tools deploy --only firestore:rules,firestore:indexes,storage --project prod

Always deploy to staging and verify before deploying to prod.
```

- [ ] **Step 6: Add a short deployment note to `AGENTS.md`**

Append:

```markdown
## Environments

Two environments, both on the shared Contabo host. `develop` deploys staging
(`genius-staging.fikia.app`), `main` deploys production
(`genius.kelelecollective.org`). See README.md for the full table.

Work goes to `develop` first. Do not push directly to `main` without the
change having run on staging.

Local development points at the `kelele-genius-staging` Firebase project.
Never repoint it at `kelele-genius`.
```

- [ ] **Step 7: Commit**

```bash
git add README.md AGENTS.md
git commit -m "Document staging and production environments"
```

---

### Task 10: End to end verification

Nothing here is new work. This is the evidence that the environment does what the spec claims, gathered in one place.

- [ ] **Step 1: Confirm the isolation guarantee**

Sign up a new account on `https://genius-staging.fikia.app` through the real form.

Then check both Firebase consoles:
- `kelele-genius-staging` Authentication: the new user is present.
- `kelele-genius` Authentication: user count unchanged, no new user.

Expected: exactly that. If the user appears in production, stop everything and report it. Isolation is the entire point of this work.

- [ ] **Step 2: Confirm the gate**

```bash
echo "unauth: $(curl -s -o /dev/null -w '%{http_code}' https://genius-staging.fikia.app/)"
echo "auth:   $(curl -s -o /dev/null -w '%{http_code}' -u '<username>:<password>' https://genius-staging.fikia.app/)"
curl -s https://genius-staging.fikia.app/robots.txt
curl -sI https://genius-staging.fikia.app/ | grep -i x-robots-tag
```
Expected: `401`, `200`, disallow-all body, noindex header.

- [ ] **Step 3: Confirm the promotion path**

```bash
git checkout develop
git commit --allow-empty -m "Verify staging pipeline"
git push
gh run watch --repo salmonswan/kelele-genius
```
Expected: staging workflow green.

Then:
```bash
git checkout main
git merge develop
git push
gh run watch --repo salmonswan/kelele-genius
```
Expected: production workflow green, and `https://genius.kelelecollective.org/` still 200.

- [ ] **Step 4: Confirm the shared host is healthy**

```bash
for h in genius.kelelecollective.org genius-staging.fikia.app wanji.fikia.app \
         mwh.fikia.app 3dtavern.io semalife.org uduma.fikia.app; do
  echo "$h -> $(curl -s -o /dev/null -w '%{http_code}' https://$h/)"
done
ssh root@62.169.31.146 'docker ps --format "{{.Names}}\t{{.Status}}" | head -20; df -h / | tail -1'
```
Expected: every site responding as before (staging 401), all containers `Up`, and disk not newly exhausted by the extra image.

- [ ] **Step 5: State the coverage honestly**

When reporting this work as complete, say what was exercised and what was not. Exercised: signup, the auth wall, both deploy workflows, production continuity. Not exercised unless you actually did it: image upload to staging Storage, the admin routes behind `/admin`, the waitlist form, and the coming-soon flag toggle. Name the gap rather than letting "staging works" imply the whole application was tested.
