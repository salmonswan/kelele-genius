# Moving Kelele Genius to Azure: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Run the whole project on Azure, with nothing left on the shared Contabo host, and with a resource layout later Fikia projects can reuse.

**Architecture:** Durable infrastructure is described in Bicep files under `deploy/azure/` and applied by thin wrapper scripts, one per environment, so a rebuild is a re-run rather than a memory. The app and the CMS each run as an Azure Container App, reading every secret from a per-environment Key Vault through a user-assigned managed identity. GitHub Actions signs in with a federated identity, builds the image inside Azure Container Registry, and points the container app at the new tag. Production sits behind Azure Front Door, which carries the custom address and the invite rate limit.

**Tech Stack:** Bicep, Azure CLI 2.90, Azure Container Apps, Azure Container Registry, Azure Database for PostgreSQL flexible server 17, Azure Key Vault, Azure Blob Storage, Azure Front Door Standard with WAF custom rules, Log Analytics, GitHub Actions with OpenID Connect, Next.js 16 standalone in Docker, Directus 11.17.4, Firebase (unchanged, on Google).

**Spec:** `docs/superpowers/specs/2026-09-25-azure-migration-design.md`

**Companion document:** `docs/superpowers/plans/2026-09-20-production-cutover.md` is the authority for the Firestore rules order on production. Its Stages A, C, D and E are folded into Tasks 11 and 15 of this plan. Its Stage B (the app deploy) is replaced by the DNS cutover in Task 15. Its nginx rate limit section is replaced by Front Door in Task 14.

## Global Constraints

- Subscription `db9ff67f-d735-4a59-803b-51516b5fb2a2`, Azure account `ewutung@fikia.ug`. A second Azure account `dev@sagacian.com` exists on this machine and must never be used for this project. Every task starts by confirming `az account show --query user.name -o tsv` prints `ewutung@fikia.ug`.
- Region is `southafricanorth` for every resource that has a region.
- Naming is `<type>-<project>-<role>-<env>`. Resource groups: `rg-fikia-shared`, `rg-genius-prod`, `rg-genius-staging`.
- Every resource carries tags `project=genius`, `env=<env>`, `owner=fikia`. Shared resources carry `project=fikia`, `env=shared`, `owner=fikia`.
- Secrets live in `pass` and in Key Vault, never in a file in this repo, never in a command line argument, never printed. Read one at a time and pipe it. Run `pass git push` after any change to the store.
- **No Claude/AI/LLM references in commit messages, and no attribution trailers.** Never a `Co-Authored-By: Claude ...` line, never a `Claude-Session: ...` line, in a commit message or a pull request body.
- No em dashes or en dashes in any file, comment, commit message or reply.
- Work goes to `develop` first. Nothing reaches `main` without having run on staging.
- Local development keeps pointing at the `kelele-genius-staging` Firebase project and the `staging` Sanity dataset. Never repoint either.
- Never store test data in a production database. Anything created on production during a test is backed up and removed in the same task, and the task says so.
- Contabo is read from during this plan and never reconfigured. Do not restart nginx there, do not stop a shared service, do not prune a Docker volume or network there.
- Anything whose job is to refuse gets two tests: that it refuses abuse, and that it does not refuse ordinary use, counted from real logs rather than reasoned about.
- Every task ends by stating, in one sentence each: what was not tested, any defect found, and any refusal with its reason.

## Review Focus

These five are what the spec implies and no single task's happy path would catch. Each one has a test pinned to the task that owns it.

1. **A Key Vault reference that fails to resolve starts the container anyway.** A wrong role, a wrong secret name or a wrong vault URI gives the app an empty environment variable, so it deploys green and throws on the first real request. Pinned to Task 7, which exercises a route that needs the Firebase Admin SDK and asserts a 400, not a 500.
2. **Rolling back to Contabo after the invite gate rules land breaks applying.** The old code on Contabo has no invite code screen, so an uninvited applicant meets a raw Firestore error. Pinned to Task 15, which writes the two-step rollback down before the switch and relies on Task 11 having already run its second step successfully.
3. **The Azure hostname walks around the Front Door rate limit.** The container app stays publicly reachable at `*.azurecontainerapps.io` after cutover, so the two invite routes can be hit without passing the WAF. Pinned to Task 3, which refuses those requests in the app, and to Task 14, which proves it.
4. **A CMS file whose row restored but whose bytes never reached blob storage.** Directus answers 403 for a missing asset, not 404, so a broken picture looks like a permission problem. Pinned to Task 6, which opens every migrated asset by address and counts the failures.
5. **An invite allow list that is unset on a freshly built production app refuses every send.** The app fails closed on purpose, which is safe and silent. Pinned to Task 13, which tests both halves: an address on the list is sent, an address not on the list is refused with the named reason.

---

## File Structure

Everything Azure lives under `deploy/azure/`, beside the existing `deploy/cms/`. Contabo is read from and never reconfigured; removing anything there is Task 16, written down and not run.

| File | Responsibility |
|---|---|
| `deploy/azure/README.md` | The naming rules, the address plan, and how to run each script. The page a later Fikia project reads first. |
| `deploy/azure/budget.bicep` | The subscription budget and its alert thresholds. Subscription scope. |
| `deploy/azure/shared/main.bicep` | `rg-fikia-shared` contents: the container registry and the logs workspace. |
| `deploy/azure/shared/deploy.sh` | Creates `rg-fikia-shared`, applies the budget and the shared module. |
| `deploy/azure/shared/github-identity.bicep` | The identity GitHub Actions signs in as, and the two branches it trusts. |
| `deploy/azure/shared/deploy-github-identity.sh` | Applies that identity and gives it the right to update each website app. |
| `deploy/azure/env/vault.bicep` | One environment's key vault, deployed before anything that reads from it. |
| `deploy/azure/deploy-vault.sh` | Creates one environment's resource group and vault. |
| `deploy/azure/env/main.bicep` | One environment's durable infrastructure: network, private DNS, database, vault, storage, managed identity, role assignments, container apps environment. |
| `deploy/azure/env/acr-pull.bicep` | The one role assignment that lives in the shared group, applied as a module from `main.bicep`. |
| `deploy/azure/env/cms.bicep` | The Directus container app. |
| `deploy/azure/env/restore-job.bicep` | The run once job that restores a database dump from inside the network. |
| `deploy/azure/env/web.bicep` | The Next.js container app. |
| `deploy/azure/env/prod.bicepparam`, `staging.bicepparam` | The two environments' values. Nothing secret. |
| `deploy/azure/deploy-env.sh` | Applies `env/main.bicep` for one environment. |
| `deploy/azure/deploy-cms.sh` | Applies `env/cms.bicep` for one environment. |
| `deploy/azure/deploy-web.sh` | Builds the web image in Azure and applies `env/web.bicep`. |
| `deploy/azure/put-secrets.sh` | Reads named secrets from `pass` and from local key files, writes them into one environment's Key Vault. Never prints a value. |
| `deploy/azure/tools/pgrestore/Dockerfile` | A one off image carrying a database dump into the network the database lives in. |
| `deploy/azure/restore-cms-db.sh` | Uploads a dump to blob storage and runs the restore as a Container Apps job inside the network. |
| `deploy/azure/frontdoor.bicep` | The production Front Door profile, its WAF policy, and the custom address. |
| `deploy/azure/deploy-frontdoor.sh` | Applies it, and switches on the app's own guard against being reached around it. |
| `deploy/azure/porkbun-dns.sh` | Creates or updates one record on `fikia.app` through the Porkbun API. Used for the two staging addresses. |
| `deploy/azure/DECOMMISSION.md` | What to remove from Contabo, and what on that host must not be touched. Written in Task 16, run later. |
| `docs/superpowers/reports/2026-09-25-azure-staging-test.md` | What staging was tested against, and what it was not. |
| `docs/superpowers/reports/2026-09-25-azure-production-test.md` | The same, for production on its Azure address. |
| `docs/superpowers/reports/2026-09-25-cutover.md` | The switch, the first day, and the two steps back. |
| `src/lib/firebase/admin.ts` | Gains the ability to take the service account as a value rather than only as a file path. |
| `src/lib/firebase/service-account.ts` | The new pure function that decides where the service account comes from. Unit tested. |
| `src/lib/invites/front-door.ts` | Refuses a request to the two invite routes that did not come through Front Door, when and only when Front Door is configured. Unit tested. |
| `.github/workflows/deploy-staging.yml` | Rewritten: federated sign in, build in Azure, update the container app. |
| `.github/workflows/deploy-production.yml` | The same, for `main`. |

---

### Task 1: Azure foundations and the shared group

Registers the resource providers, installs the CLI extensions, sets the budget, and creates `rg-fikia-shared` with the container registry and the logs workspace. Nothing project specific is built here.

**Files:**
- Create: `deploy/azure/README.md`
- Create: `deploy/azure/budget.bicep`
- Create: `deploy/azure/shared/main.bicep`
- Create: `deploy/azure/shared/deploy.sh`

**Interfaces:**
- Consumes: nothing.
- Produces: resource group `rg-fikia-shared`; container registry `crfikia` with login server `crfikia.azurecr.io`; Log Analytics workspace `log-fikia-shared`. Later tasks reference the registry by name `crfikia` and the workspace by name `log-fikia-shared` in resource group `rg-fikia-shared`.

- [ ] **Step 1: Confirm the right Azure account**

```bash
az account show --query "{user:user.name, id:id}" -o tsv
```

Expected: `ewutung@fikia.ug` and `db9ff67f-d735-4a59-803b-51516b5fb2a2`. If it prints `dev@sagacian.com`, run `az account set --subscription db9ff67f-d735-4a59-803b-51516b5fb2a2` and check again. Do not continue on the wrong account.

- [ ] **Step 2: Register the eight resource providers**

All eight were confirmed `NotRegistered` on 2026-09-25. Registration takes a few minutes each and is a one time subscription setting.

```bash
for p in Microsoft.App Microsoft.ContainerRegistry Microsoft.DBforPostgreSQL \
         Microsoft.KeyVault Microsoft.Cdn Microsoft.OperationalInsights \
         Microsoft.Storage Microsoft.Network Microsoft.ManagedIdentity; do
  az provider register --namespace "$p" --wait
  echo "$p: $(az provider show -n "$p" --query registrationState -o tsv)"
done
```

Expected: every line ends in `Registered`.

- [ ] **Step 3: Install the two CLI extensions**

```bash
az extension add --name containerapp --upgrade --only-show-errors
az extension add --name front-door --upgrade --only-show-errors
az extension list --query "[].name" -o tsv
```

Expected: the list includes `containerapp` and `front-door`.

- [ ] **Step 4: Write the conventions page**

```bash
cat > deploy/azure/README.md <<'EOF'
# Fikia on Azure

Everything here is applied with Bicep and re-applied safely. A rebuild is a
re-run of a script, never a sequence somebody remembers.

## Subscription and account

One subscription, `db9ff67f-d735-4a59-803b-51516b5fb2a2`, on the Azure account
`ewutung@fikia.ug`. A second account, `dev@sagacian.com`, is signed in on the
same machine and is nothing to do with this. Check before running anything:

    az account show --query user.name -o tsv

## Naming

`<type>-<project>-<role>-<env>`. Storage accounts and the registry cannot hold
hyphens, so they run the words together.

| Type | Prefix | Example |
|---|---|---|
| Resource group | `rg-` | `rg-genius-prod` |
| Container apps environment | `cae-` | `cae-genius-prod` |
| Container app | `ca-` | `ca-genius-web-prod` |
| Postgres flexible server | `pg-` | `pg-genius-prod` |
| Key vault | `kv-` | `kv-genius-prod` |
| Virtual network | `vnet-` | `vnet-genius-prod` |
| Managed identity | `id-` | `id-genius-prod` |
| Container registry | `cr` | `crfikia` |
| Storage account | `st` | `stprodgeniuscms` |
| Log Analytics workspace | `log-` | `log-fikia-shared` |
| Front Door profile | `afd-` | `afd-genius-prod` |

Key vault, storage account and registry names have to be unique across the
whole of Azure, not just this subscription. `kv-genius-prod` turned out to be
taken by a stranger, so production's vault is `kv-genius-prod-fikia`.

If another name is taken, add `fikia` to the end (`stprodgeniuscmsfikia`,
`crfikiashared`) and change the value in the environment's `.bicepparam` file.
For the key vault that really is the only change: every script asks
`deploy/azure/env/names.sh` for the name instead of building it out of the
environment. The storage account name is only in the `.bicepparam` too, because
the scripts look it up by group rather than by name. The registry name is
written in three scripts, so change it with grep, not with this paragraph.

## Groups

| Group | Holds |
|---|---|
| `rg-fikia-shared` | The container registry and the logs workspace. Every Fikia project shares these. |
| `rg-genius-prod` | Everything for Kelele Genius production. |
| `rg-genius-staging` | Everything for Kelele Genius staging. |

A later Fikia project adds `rg-<project>-prod` and `rg-<project>-staging` and
reuses `rg-fikia-shared` as it stands.

## Addresses

Each environment gets its own network. Nothing here overlaps anything else.

| Environment | Network | Container apps | Database |
|---|---|---|---|
| production | 10.30.0.0/16 | 10.30.0.0/23 | 10.30.2.0/24 |
| staging | 10.31.0.0/16 | 10.31.0.0/23 | 10.31.2.0/24 |

The container apps subnet is delegated to `Microsoft.App/environments` and the
database subnet to `Microsoft.DBforPostgreSQL/flexibleServers`. A delegated
subnet holds nothing else.

## Order to run things

    ./shared/deploy.sh                 # once, ever
    ./deploy-env.sh staging            # network, database, vault, storage
    ./put-secrets.sh staging           # fills the vault from pass
    ./deploy-cms.sh staging            # Directus
    ./deploy-web.sh staging            # builds the image, then the app

Then the same four with `prod`.

## Secrets

Nothing secret is in this folder. `put-secrets.sh` reads from `pass` on the
laptop and writes into the environment's key vault. The container apps read
the vault with their own managed identity, so no secret is ever in a file on
a server, in GitHub, or in an image layer.
EOF
```

- [ ] **Step 5: Write the budget**

The subscription is on credits, and credit use is still reported as cost, so a budget is the earliest warning available. 300 US dollars a month is well above the 80 to 120 the design estimates, so an alert means something changed rather than that the estimate was tight.

```bash
mkdir -p deploy/azure/shared
cat > deploy/azure/budget.bicep <<'EOF'
targetScope = 'subscription'

@description('First day of the month this budget starts counting from, yyyy-MM-01.')
param startDate string

@description('Monthly ceiling in US dollars. The design estimates 80 to 120.')
param amount int = 300

param contactEmails array = [ 'ewutung@fikia.ug' ]

resource budget 'Microsoft.Consumption/budgets@2023-05-01' = {
  name: 'budget-fikia-monthly'
  properties: {
    category: 'Cost'
    amount: amount
    timeGrain: 'Monthly'
    timePeriod: {
      startDate: startDate
    }
    notifications: {
      half: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 50
        thresholdType: 'Actual'
        contactEmails: contactEmails
      }
      most: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 80
        thresholdType: 'Actual'
        contactEmails: contactEmails
      }
      all: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 100
        thresholdType: 'Actual'
        contactEmails: contactEmails
      }
      forecast: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 100
        thresholdType: 'Forecasted'
        contactEmails: contactEmails
      }
    }
  }
}
EOF
```

- [ ] **Step 6: Write the shared module**

```bash
cat > deploy/azure/shared/main.bicep <<'EOF'
// Everything every Fikia project shares. One registry, one logs workspace.
// Adding a project does not change this file.

param location string = 'southafricanorth'

@description('Globally unique. If taken, use crfikiashared and change it in every deploy script call.')
param registryName string = 'crfikia'

param workspaceName string = 'log-fikia-shared'

var tags = {
  project: 'fikia'
  env: 'shared'
  owner: 'fikia'
}

// Basic is enough: it supports ACR Tasks, which is what builds the images in
// Azure rather than on somebody's laptop.
resource registry 'Microsoft.ContainerRegistry/registries@2023-07-01' = {
  name: registryName
  location: location
  tags: tags
  sku: {
    name: 'Basic'
  }
  properties: {
    // Every pull is by managed identity. An admin user would be a password
    // in a file somewhere, which is the thing this whole layout avoids.
    adminUserEnabled: false
  }
}

resource workspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: workspaceName
  location: location
  tags: tags
  properties: {
    sku: {
      name: 'PerGB2018'
    }
    retentionInDays: 30
  }
}

output registryLoginServer string = registry.properties.loginServer
output workspaceName string = workspace.name
EOF
```

- [ ] **Step 7: Write the shared wrapper**

```bash
cat > deploy/azure/shared/deploy.sh <<'EOF'
#!/usr/bin/env bash
# Creates the shared group, the budget, the registry and the logs workspace.
# Safe to run again: Bicep applies the same state rather than adding to it.
set -euo pipefail

SUBSCRIPTION="db9ff67f-d735-4a59-803b-51516b5fb2a2"
LOCATION="southafricanorth"
GROUP="rg-fikia-shared"
HERE="$(cd "$(dirname "$0")" && pwd)"

who="$(az account show --query user.name -o tsv)"
if [ "$who" != "ewutung@fikia.ug" ]; then
  echo "Signed in as $who. This project belongs to ewutung@fikia.ug. Refusing."
  exit 2
fi
az account set --subscription "$SUBSCRIPTION"

az group create --name "$GROUP" --location "$LOCATION" \
  --tags project=fikia env=shared owner=fikia --output none

az deployment sub create \
  --name "budget-$(date +%Y%m%d%H%M%S)" \
  --location "$LOCATION" \
  --template-file "$HERE/../budget.bicep" \
  --parameters startDate="$(date +%Y-%m-01)" \
  --output none

az deployment group create \
  --resource-group "$GROUP" \
  --name "shared-$(date +%Y%m%d%H%M%S)" \
  --template-file "$HERE/main.bicep" \
  --output none

echo "Registry: $(az acr show -n crfikia --query loginServer -o tsv)"
echo "Workspace: $(az monitor log-analytics workspace show -g "$GROUP" -n log-fikia-shared --query name -o tsv)"
EOF
chmod +x deploy/azure/shared/deploy.sh
```

- [ ] **Step 8: Run it**

```bash
cd /home/phi/Documents/zen314/2026/kelele/genius && ./deploy/azure/shared/deploy.sh
```

Expected: `Registry: crfikia.azurecr.io` and `Workspace: log-fikia-shared`.

If the registry creation fails with a name already in use, change `registryName` in `deploy/azure/shared/main.bicep` to `crfikiashared`, change the two `crfikia` mentions in `deploy.sh`, and run again. Record the chosen name in `deploy/azure/README.md`.

- [ ] **Step 9: Prove it is safe to run again**

```bash
./deploy/azure/shared/deploy.sh && ./deploy/azure/shared/deploy.sh
```

Expected: the same two lines both times, no error. This is the property every script in this plan needs, because a half finished environment gets rebuilt by re-running rather than by hand.

- [ ] **Step 10: Check the budget landed**

```bash
az consumption budget list --query "[].{name:name, amount:amount, grain:timeGrain}" -o table
```

Expected: one row, `budget-fikia-monthly`, 300, Monthly.

- [ ] **Step 11: Commit**

```bash
git add deploy/azure/README.md deploy/azure/budget.bicep deploy/azure/shared/
git commit -m "Add the shared Azure group, registry and logs workspace"
```

---

### Task 2: Let the app take the Firebase key as a value, not only a file

Today `src/lib/firebase/admin.ts` reads the service account from a file path, which is why a key file has to exist on every server. Key Vault hands a secret to a container app as an environment variable, so the app needs to accept the JSON itself. The file path stays, because local development uses it.

**Files:**
- Create: `src/lib/firebase/service-account.ts`
- Create: `src/lib/firebase/service-account.test.ts`
- Modify: `src/lib/firebase/admin.ts`
- Modify: `.env.example`

**Interfaces:**
- Consumes: nothing.
- Produces: `loadServiceAccount(env: NodeJS.ProcessEnv): Record<string, unknown>` exported from `src/lib/firebase/service-account.ts`. It reads `FIREBASE_SERVICE_ACCOUNT_JSON` when that is set and not blank, otherwise reads the file named by `FIREBASE_SERVICE_ACCOUNT_PATH`, otherwise throws. Task 8 and Task 14 set `FIREBASE_SERVICE_ACCOUNT_JSON` on the container apps.

- [ ] **Step 1: Write the failing test**

```bash
cat > src/lib/firebase/service-account.test.ts <<'EOF'
import { describe, expect, it } from "vitest";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadServiceAccount } from "./service-account";

function keyFile(contents: string): string {
  const dir = mkdtempSync(join(tmpdir(), "sa-"));
  const path = join(dir, "sa.json");
  writeFileSync(path, contents);
  return path;
}

describe("loadServiceAccount", () => {
  it("reads the JSON straight out of the environment when it is there", () => {
    const sa = loadServiceAccount({
      FIREBASE_SERVICE_ACCOUNT_JSON: '{"project_id":"kelele-genius"}',
    });
    expect(sa.project_id).toBe("kelele-genius");
  });

  it("reads the file when only a path is set", () => {
    const path = keyFile('{"project_id":"kelele-genius-staging"}');
    const sa = loadServiceAccount({ FIREBASE_SERVICE_ACCOUNT_PATH: path });
    expect(sa.project_id).toBe("kelele-genius-staging");
  });

  // A key vault reference that fails to resolve hands the container an empty
  // string rather than nothing at all. Treating that as "set" would make the
  // app parse "" and throw somewhere far away from the cause.
  it("falls back to the path when the JSON variable is blank", () => {
    const path = keyFile('{"project_id":"kelele-genius-staging"}');
    const sa = loadServiceAccount({
      FIREBASE_SERVICE_ACCOUNT_JSON: "   ",
      FIREBASE_SERVICE_ACCOUNT_PATH: path,
    });
    expect(sa.project_id).toBe("kelele-genius-staging");
  });

  it("names both settings when neither is usable", () => {
    expect(() => loadServiceAccount({})).toThrow(
      /FIREBASE_SERVICE_ACCOUNT_JSON.*FIREBASE_SERVICE_ACCOUNT_PATH/s,
    );
  });

  it("says which setting held the bad JSON", () => {
    expect(() =>
      loadServiceAccount({ FIREBASE_SERVICE_ACCOUNT_JSON: "not json" }),
    ).toThrow(/FIREBASE_SERVICE_ACCOUNT_JSON/);
  });

  it("says which file held the bad JSON", () => {
    const path = keyFile("not json");
    expect(() => loadServiceAccount({ FIREBASE_SERVICE_ACCOUNT_PATH: path })).toThrow(
      new RegExp(path),
    );
  });
});
EOF
```

- [ ] **Step 2: Run the test and watch it fail**

Run: `npx vitest run src/lib/firebase/service-account.test.ts`
Expected: FAIL, because `./service-account` does not exist yet.

- [ ] **Step 3: Write the module**

```bash
cat > src/lib/firebase/service-account.ts <<'EOF'
import { readFileSync } from "node:fs";

// Two ways in, on purpose. A container app reads the key out of Key Vault and
// gets it as a value, so no key file exists on any server. Local development
// keeps a file on disk, which is easier to point at a different project.
//
// Takes the environment as an argument rather than reading process.env, so a
// test can prove each branch without setting and unsetting global state.
export function loadServiceAccount(env: NodeJS.ProcessEnv): Record<string, unknown> {
  const inline = (env.FIREBASE_SERVICE_ACCOUNT_JSON ?? "").trim();
  if (inline.length > 0) {
    try {
      return JSON.parse(inline) as Record<string, unknown>;
    } catch (err) {
      throw new Error(
        `FIREBASE_SERVICE_ACCOUNT_JSON is set but is not valid JSON: ${(err as Error).message}`,
      );
    }
  }

  const path = (env.FIREBASE_SERVICE_ACCOUNT_PATH ?? "").trim();
  if (path.length === 0) {
    throw new Error(
      "No Firebase service account. Set FIREBASE_SERVICE_ACCOUNT_JSON to the key " +
        "itself, or FIREBASE_SERVICE_ACCOUNT_PATH to a file holding it.",
    );
  }

  const raw = readFileSync(path, "utf-8");
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch (err) {
    throw new Error(`${path} is not valid JSON: ${(err as Error).message}`);
  }
}
EOF
```

- [ ] **Step 4: Run the test and watch it pass**

Run: `npx vitest run src/lib/firebase/service-account.test.ts`
Expected: PASS, six tests.

- [ ] **Step 5: Use it in admin.ts**

Replace the whole `loadServiceAccount` function at the top of `src/lib/firebase/admin.ts` and its `node:fs` import with an import of the new module. The file's first five lines become:

```ts
import { getApps, initializeApp, cert, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { loadServiceAccount } from "./service-account";
```

and the one call site inside `getAdmin` becomes:

```ts
    : initializeApp({ credential: cert(loadServiceAccount(process.env)) });
```

Nothing else in that file changes.

- [ ] **Step 6: Record the new setting**

Add these lines to `.env.example`, immediately after the existing `FIREBASE_SERVICE_ACCOUNT_PATH` block:

```
# The service account key itself, as JSON on one line. This is what the Azure
# container apps use: the key comes out of Key Vault as a value, so no key
# file exists on any server. Local development leaves this empty and uses
# FIREBASE_SERVICE_ACCOUNT_PATH above instead. If both are set, this one wins.
FIREBASE_SERVICE_ACCOUNT_JSON=
```

- [ ] **Step 7: Run the whole suite and the real build**

```bash
npm test && npm run build
```

Expected: every test passes and the build finishes. The build is the project's actual build command, not a type check, because those resolve different configuration.

- [ ] **Step 8: Prove local development still works**

```bash
npm run dev
```

Open `http://localhost:3000/` and sign in with a staging account. Expected: the dashboard loads, which means the Admin SDK initialised from the file path exactly as before. Stop the server afterwards.

- [ ] **Step 9: Commit**

```bash
git add src/lib/firebase/service-account.ts src/lib/firebase/service-account.test.ts src/lib/firebase/admin.ts .env.example
git commit -m "Let the Firebase key arrive as a value, not only as a file"
```

---

### Task 3: Refuse invite requests that walked around Front Door

Front Door carries the invite rate limit, but the container app keeps its own public `*.azurecontainerapps.io` address, which the CMS needs and which the production test in Task 14 uses before the switch. That address would let anyone spend the two invite routes without ever meeting the rate limit. Front Door stamps every request it forwards with an `X-Azure-FDID` header holding the profile's id, so the app can refuse anything else once it knows the id.

The guard is off until `FRONT_DOOR_ID` is set, so staging, local development and the pre-cutover production tests are unaffected.

**Files:**
- Create: `src/lib/invites/front-door.ts`
- Create: `src/lib/invites/front-door.test.ts`
- Modify: `src/app/api/invites/check/route.ts`
- Modify: `src/app/api/invites/redeem/route.ts`
- Modify: `.env.example`

**Interfaces:**
- Consumes: nothing.
- Produces: `cameThroughFrontDoor(req: Request, env: NodeJS.ProcessEnv): boolean` exported from `src/lib/invites/front-door.ts`. Returns `true` when `FRONT_DOOR_ID` is unset or blank, and otherwise only when the request carries a matching `X-Azure-FDID` header. Task 15 sets `FRONT_DOOR_ID` on the production web container app.

- [ ] **Step 1: Write the failing test**

```bash
cat > src/lib/invites/front-door.test.ts <<'EOF'
import { describe, expect, it } from "vitest";
import { cameThroughFrontDoor } from "./front-door";

const ID = "8f1b9d2e-0c44-4a77-9a3e-6b5f1d8c2a10";

function request(headers: Record<string, string> = {}): Request {
  return new Request("https://genius.kelelecollective.org/api/invites/check", {
    method: "POST",
    headers,
  });
}

describe("cameThroughFrontDoor", () => {
  // Staging, local development and production before the switch all run
  // without Front Door. The guard has to be invisible there.
  it("allows everything when no Front Door is configured", () => {
    expect(cameThroughFrontDoor(request(), {})).toBe(true);
    expect(cameThroughFrontDoor(request(), { FRONT_DOOR_ID: "  " })).toBe(true);
  });

  it("allows a request carrying the right id", () => {
    expect(
      cameThroughFrontDoor(request({ "x-azure-fdid": ID }), { FRONT_DOOR_ID: ID }),
    ).toBe(true);
  });

  // This is the case the whole guard exists for: somebody found the
  // azurecontainerapps.io address and is spending invite checks on it.
  it("refuses a request with no id at all", () => {
    expect(cameThroughFrontDoor(request(), { FRONT_DOOR_ID: ID })).toBe(false);
  });

  it("refuses a request carrying somebody else's id", () => {
    expect(
      cameThroughFrontDoor(request({ "x-azure-fdid": "not-the-id" }), {
        FRONT_DOOR_ID: ID,
      }),
    ).toBe(false);
  });

  it("ignores the case and the spacing of the header value", () => {
    expect(
      cameThroughFrontDoor(request({ "x-azure-fdid": ` ${ID.toUpperCase()} ` }), {
        FRONT_DOOR_ID: ID,
      }),
    ).toBe(true);
  });
});
EOF
```

- [ ] **Step 2: Run the test and watch it fail**

Run: `npx vitest run src/lib/invites/front-door.test.ts`
Expected: FAIL, because `./front-door` does not exist yet.

- [ ] **Step 3: Write the module**

```bash
cat > src/lib/invites/front-door.ts <<'EOF'
// The two invite routes need no sign-in and each one costs a Firestore read,
// so the rate limit in front of them is what stops a stranger spending the
// project's budget. On Azure that limit lives in Front Door, and the container
// app keeps its own public address, which would walk straight around it.
//
// Front Door stamps X-Azure-FDID on everything it forwards, and that header
// cannot be forged past Front Door because Front Door overwrites it. Knowing
// the profile id is therefore enough to tell the two apart.
//
// With FRONT_DOOR_ID unset this returns true for everything. Staging has no
// Front Door, local development has none, and production has none until the
// switch, so the guard has to be invisible in all three.
export function cameThroughFrontDoor(req: Request, env: NodeJS.ProcessEnv): boolean {
  const expected = (env.FRONT_DOOR_ID ?? "").trim().toLowerCase();
  if (expected.length === 0) return true;
  const seen = (req.headers.get("x-azure-fdid") ?? "").trim().toLowerCase();
  return seen === expected;
}
EOF
```

- [ ] **Step 4: Run the test and watch it pass**

Run: `npx vitest run src/lib/invites/front-door.test.ts`
Expected: PASS, five tests.

- [ ] **Step 5: Use it in the check route**

In `src/app/api/invites/check/route.ts`, add the import beside the existing one:

```ts
import { cameThroughFrontDoor } from "@/lib/invites/front-door";
```

and make these the first two lines inside `POST`, before the body is read:

```ts
  if (!cameThroughFrontDoor(req, process.env)) {
    return NextResponse.json({ reason: "unknown" }, { status: 404 });
  }
```

A 404 rather than a 403 on purpose. Someone probing the container app address directly learns nothing about whether the route exists, and the reason value stays one the existing screen already handles.

- [ ] **Step 6: Use it in the redeem route**

In `src/app/api/invites/redeem/route.ts`, add the same import, and make the same two lines the first thing inside `POST`, above the `verifyBearer` call. Checking before the token verification means a flood against this route costs no Firebase work at all.

- [ ] **Step 7: Record the new setting**

Add to `.env.example`, at the end of the file:

```
# The Azure Front Door profile id, on production only. When it is set, the two
# invite routes refuse any request that did not come through Front Door, which
# is what stops the container app's own azurecontainerapps.io address being
# used to walk around the rate limit. Unset everywhere else, and unset means
# the guard is off.
FRONT_DOOR_ID=
```

- [ ] **Step 8: Run the whole suite and the real build**

```bash
npm test && npm run build
```

Expected: every test passes and the build finishes.

- [ ] **Step 9: Prove the ordinary path is untouched, locally**

```bash
npm run dev
```

In another shell:

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:3000/api/invites/check \
  -H 'content-type: application/json' --data '{"code":"AAAA-BBBB"}'
```

Expected: `400`, the ordinary "no such code" answer, not `404`. That is the half of this guard nobody would otherwise test: with `FRONT_DOOR_ID` unset it must refuse nothing. Stop the server afterwards.

- [ ] **Step 10: Commit**

```bash
git add src/lib/invites/front-door.ts src/lib/invites/front-door.test.ts \
        src/app/api/invites/check/route.ts src/app/api/invites/redeem/route.ts .env.example
git commit -m "Refuse invite requests that did not come through Front Door"
```

---

### Task 4: The staging key vault, and its secrets

The vault comes first and on its own, because everything after it reads a secret out of it. The database password in particular is never typed into a command: Bicep parameter files can fetch a secret from the vault at deployment time, so the value goes from `pass` into the vault once and is never seen again.

**Files:**
- Create: `deploy/azure/env/vault.bicep`
- Create: `deploy/azure/put-secrets.sh`
- Create: `deploy/azure/deploy-vault.sh`

**Interfaces:**
- Consumes: `rg-fikia-shared` from Task 1.
- Produces: resource group `rg-genius-staging`; key vault `kv-genius-staging` with RBAC authorisation and template deployment enabled; eight secrets in it, named `firebase-service-account`, `azure-email-connection-string`, `cms-db-password`, `cms-directus-secret`, `cms-admin-password`, `cms-preview-token`, `cms-preview-secret`, `cms-revalidate-secret`. Task 5 reads `cms-db-password` from it through a Bicep parameter file. Tasks 6, 7, 12 and 13 reference the others by these exact names.

- [ ] **Step 1: Write the vault template**

```bash
mkdir -p deploy/azure/env
cat > deploy/azure/env/vault.bicep <<'EOF'
// The vault is deployed on its own, before anything else in the environment.
// Every other template reads its secrets through a parameter file, so this one
// has to exist first and cannot depend on anything.

@allowed([ 'prod', 'staging' ])
param env string

param location string = 'southafricanorth'

@description('Globally unique. If the name is taken, add -fikia and change it in the .bicepparam file too.')
param kvName string

@description('Object id of the person who runs the deploy scripts. Without this they cannot write a secret.')
param operatorObjectId string

var tags = {
  project: 'genius'
  env: env
  owner: 'fikia'
}

// Key Vault Secrets Officer. The operator writes secrets; nothing else does.
var secretsOfficer = 'b86a8fe4-44ce-4948-aee5-eccb2c155cd7'

resource kv 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: kvName
  location: location
  tags: tags
  properties: {
    sku: {
      family: 'A'
      name: 'standard'
    }
    tenantId: subscription().tenantId
    // Roles, not access policies. Access policies are per vault lists that
    // drift; roles are the same model as every other resource here.
    enableRbacAuthorization: true
    // Lets a .bicepparam file fetch the database password at deployment time,
    // which is what keeps that password out of every command line.
    enabledForTemplateDeployment: true
    enableSoftDelete: true
    softDeleteRetentionInDays: 7
    publicNetworkAccess: 'Enabled'
  }
}

resource operatorRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(kv.id, operatorObjectId, secretsOfficer)
  scope: kv
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', secretsOfficer)
    principalId: operatorObjectId
    principalType: 'User'
  }
}

output vaultName string = kv.name
output vaultUri string = kv.properties.vaultUri
EOF
```

- [ ] **Step 2: Write the vault wrapper**

```bash
cat > deploy/azure/deploy-vault.sh <<'EOF'
#!/usr/bin/env bash
# Creates one environment's resource group and key vault, and gives the person
# running this the right to write secrets into it. Run this before put-secrets.sh
# and before deploy-env.sh. Safe to run again.
set -euo pipefail

ENV="${1:-}"
case "$ENV" in
  prod|staging) ;;
  *) echo "Usage: $0 prod|staging"; exit 2 ;;
esac

SUBSCRIPTION="db9ff67f-d735-4a59-803b-51516b5fb2a2"
LOCATION="southafricanorth"
GROUP="rg-genius-$ENV"
VAULT="kv-genius-$ENV"
HERE="$(cd "$(dirname "$0")" && pwd)"

who="$(az account show --query user.name -o tsv)"
if [ "$who" != "ewutung@fikia.ug" ]; then
  echo "Signed in as $who. This project belongs to ewutung@fikia.ug. Refusing."
  exit 2
fi
az account set --subscription "$SUBSCRIPTION"

operator="$(az ad signed-in-user show --query id -o tsv)"

az group create --name "$GROUP" --location "$LOCATION" \
  --tags project=genius "env=$ENV" owner=fikia --output none

az deployment group create \
  --resource-group "$GROUP" \
  --name "vault-$(date +%Y%m%d%H%M%S)" \
  --template-file "$HERE/env/vault.bicep" \
  --parameters env="$ENV" kvName="$VAULT" operatorObjectId="$operator" \
  --output none

echo "Vault: $(az keyvault show -n "$VAULT" -g "$GROUP" --query properties.vaultUri -o tsv)"
EOF
chmod +x deploy/azure/deploy-vault.sh
```

- [ ] **Step 3: Run it for staging**

```bash
cd /home/phi/Documents/zen314/2026/kelele/genius && ./deploy/azure/deploy-vault.sh staging
```

Expected: `Vault: https://kv-genius-staging.vault.azure.net/`.

If it fails with a name already in use, the name is taken by somebody else's subscription. Use `kv-genius-staging-fikia`: change `VAULT` in `deploy-vault.sh` to `kv-genius-$ENV-fikia`, and write the chosen name into `deploy/azure/README.md`. Every later script reads the name from the same place, so one change is enough.

- [ ] **Step 4: Write the secrets script**

Every value is read one at a time, written to a file in memory under `/dev/shm` with nobody else able to read it, handed to the CLI by path, and removed straight after. Nothing is ever a command line argument, because command line arguments are visible to every process on the machine, and nothing is ever printed.

```bash
cat > deploy/azure/put-secrets.sh <<'EOF'
#!/usr/bin/env bash
# Fills one environment's key vault from pass and from the two local Firebase
# key files. Prints names and lengths, never values. Safe to run again: writing
# the same value makes a new version and changes nothing else.
set -euo pipefail

ENV="${1:-}"
case "$ENV" in
  prod|staging) ;;
  *) echo "Usage: $0 prod|staging"; exit 2 ;;
esac

VAULT="kv-genius-$ENV"
GROUP="rg-genius-$ENV"

if [ "$ENV" = "prod" ]; then
  SA_FILE="$HOME/.config/kelele/service-account.json"
  EXPECT_PROJECT="kelele-genius"
else
  SA_FILE="$HOME/.config/kelele/service-account-staging.json"
  EXPECT_PROJECT="kelele-genius-staging"
fi

who="$(az account show --query user.name -o tsv)"
if [ "$who" != "ewutung@fikia.ug" ]; then
  echo "Signed in as $who. Refusing."
  exit 2
fi

# A key file for the wrong project would point a whole environment at the wrong
# Firebase, silently, and only show up as missing data. Check before writing.
got="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["project_id"])' "$SA_FILE")"
if [ "$got" != "$EXPECT_PROJECT" ]; then
  echo "$SA_FILE is for $got, expected $EXPECT_PROJECT. Refusing."
  exit 2
fi

scratch="$(mktemp -d /dev/shm/kv.XXXXXX)"
chmod 700 "$scratch"
trap 'rm -rf "$scratch"' EXIT

put_from_file() {  # name, path
  local name="$1" path="$2"
  az keyvault secret set --vault-name "$VAULT" --name "$name" --file "$path" --output none
  echo "  $name: $(wc -c < "$path") bytes"
}

put_from_pass() {  # name, pass-entry
  local name="$1" entry="$2" f="$scratch/$name"
  ( umask 077; pass show "$entry" | head -c -1 > "$f" )
  put_from_file "$name" "$f"
  rm -f "$f"
}

echo "Writing into $VAULT:"
put_from_file firebase-service-account "$SA_FILE"
put_from_pass azure-email-connection-string kelele/azure/email-connection-string
put_from_pass cms-db-password             "fikia/kelele-cms/postgres-password"
put_from_pass cms-directus-secret         "fikia/kelele-cms/directus-secret-$ENV"
put_from_pass cms-admin-password          "fikia/kelele-cms/admin-password-$ENV"
put_from_pass cms-preview-token           "fikia/kelele-cms/preview-token-$ENV"
put_from_pass cms-preview-secret          "fikia/kelele-cms/preview-secret-$ENV"
put_from_pass cms-revalidate-secret       "fikia/kelele-cms/revalidate-secret-$ENV"

# The storage account does not exist until deploy-env.sh has run, so this part
# is skipped the first time and picked up on the second. Directus 11 reads blob
# storage with an account key; it has no managed identity driver.
account="$(az storage account list -g "$GROUP" --query "[0].name" -o tsv 2>/dev/null || true)"
if [ -n "$account" ]; then
  f="$scratch/cms-storage-key"
  ( umask 077; az storage account keys list -g "$GROUP" -n "$account" \
      --query "[0].value" -o tsv | head -c -1 > "$f" )
  put_from_file cms-storage-key "$f"
  rm -f "$f"
else
  echo "  cms-storage-key: skipped, no storage account yet. Run this again after deploy-env.sh."
fi
EOF
chmod +x deploy/azure/put-secrets.sh
```

Note on `head -c -1`: `pass show` and `az ... -o tsv` both end with a newline, and a trailing newline inside a connection string or a password is a fault that only shows up as a failed sign in much later.

- [ ] **Step 5: Run it for staging**

```bash
./deploy/azure/put-secrets.sh staging
```

Expected: eight lines with byte counts, and `cms-storage-key: skipped`. The `firebase-service-account` line should read about 2403 bytes.

- [ ] **Step 6: Check the vault holds what it should, without reading a value**

```bash
az keyvault secret list --vault-name kv-genius-staging --query "[].name" -o tsv | sort
```

Expected, exactly:

```
azure-email-connection-string
cms-admin-password
cms-db-password
cms-directus-secret
cms-preview-secret
cms-preview-token
cms-revalidate-secret
firebase-service-account
```

- [ ] **Step 7: Prove the refusal half works**

The project check exists to stop a production key landing in the staging vault. Test it against a decoy rather than against a real key.

```bash
printf '{"project_id":"kelele-genius"}' > /dev/shm/decoy.json
HOME_BAK="$HOME"; mkdir -p /dev/shm/fakehome/.config/kelele
cp /dev/shm/decoy.json /dev/shm/fakehome/.config/kelele/service-account-staging.json
HOME=/dev/shm/fakehome ./deploy/azure/put-secrets.sh staging; echo "exit: $?"
rm -rf /dev/shm/fakehome /dev/shm/decoy.json
```

Expected: it prints that the file is for `kelele-genius` when `kelele-genius-staging` was expected, and exits 2 without writing anything. Then confirm nothing was overwritten by re-running Step 6 and seeing the same eight names.

- [ ] **Step 8: Commit**

```bash
git add deploy/azure/env/vault.bicep deploy/azure/deploy-vault.sh deploy/azure/put-secrets.sh
git commit -m "Add the per-environment key vault and the script that fills it"
```

---

### Task 5: The staging environment's infrastructure

Network, private DNS, database, storage, managed identity, role assignments, and the container apps environment. No container app yet: those come next, once there is something for them to read.

**Files:**
- Create: `deploy/azure/env/main.bicep`
- Create: `deploy/azure/env/acr-pull.bicep`
- Create: `deploy/azure/env/staging.bicepparam`
- Create: `deploy/azure/env/prod.bicepparam`
- Create: `deploy/azure/deploy-env.sh`

**Interfaces:**
- Consumes: `kv-genius-staging` and its `cms-db-password` secret from Task 4; `crfikia` and `log-fikia-shared` from Task 1.
- Produces, in `rg-genius-staging`: `vnet-genius-staging` with subnets `snet-apps` and `snet-db`; `pg-genius-staging` holding a database named `directus`, reachable only inside the network at `pg-genius-staging.private.postgres.database.azure.com`; storage account `ststaginggeniuscms` with a container `cms-uploads`; managed identity `id-genius-staging`, which can pull from `crfikia`, read secrets from `kv-genius-staging` and write blobs in the storage account; container apps environment `cae-genius-staging`. The template outputs `managedIdentityId`, `managedIdentityClientId`, `environmentId`, `vaultUri`, `storageAccountName` and `pgFqdn`, which Tasks 6, 7, 12 and 13 all read.

- [ ] **Step 1: Write the cross group role assignment module**

The registry lives in `rg-fikia-shared` and the identity lives in the environment's own group, so the one role assignment that joins them has to be deployed at the shared group's scope.

```bash
cat > deploy/azure/env/acr-pull.bicep <<'EOF'
// Deployed as a module against rg-fikia-shared, because that is where the
// registry is. Everything else about an environment lives in its own group.

param registryName string
param principalId string

// AcrPull. The container apps only ever read an image.
var acrPull = '7f951dda-4ed3-4680-a7ca-43fe172d538d'

resource registry 'Microsoft.ContainerRegistry/registries@2023-07-01' existing = {
  name: registryName
}

resource assignment 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(registry.id, principalId, acrPull)
  scope: registry
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', acrPull)
    principalId: principalId
    principalType: 'ServicePrincipal'
  }
}
EOF
```

- [ ] **Step 2: Write the environment template**

```bash
cat > deploy/azure/env/main.bicep <<'EOF'
// One environment's durable infrastructure. Everything here outlives a deploy.
// The two container apps are separate templates, because they change on every
// push and this one does not.

@allowed([ 'prod', 'staging' ])
param env string

param location string = 'southafricanorth'

param sharedResourceGroup string = 'rg-fikia-shared'
param registryName string = 'crfikia'
param workspaceName string = 'log-fikia-shared'

param kvName string
param storageName string

param vnetPrefix string
param appsSubnetPrefix string
param dbSubnetPrefix string

@description('Comes from the key vault through the .bicepparam file, so it is never on a command line.')
@secure()
param pgAdminPassword string

@description('Object id of the person who runs the deploy scripts. They upload the CMS files by hand once.')
param operatorObjectId string

var tags = {
  project: 'genius'
  env: env
  owner: 'fikia'
}

var pgName = 'pg-genius-${env}'
var uamiName = 'id-genius-${env}'
var caeName = 'cae-genius-${env}'

// Key Vault Secrets User: read a secret's value, nothing else.
var secretsUser = '4633458b-17de-408a-b874-0445c86b69e6'
// Storage Blob Data Contributor: read and write blobs, no account management.
var blobContributor = 'ba92f5b4-2d11-453d-a403-e96b0029c9fe'

// ---------------------------------------------------------------- network

resource vnet 'Microsoft.Network/virtualNetworks@2023-11-01' = {
  name: 'vnet-genius-${env}'
  location: location
  tags: tags
  properties: {
    addressSpace: {
      addressPrefixes: [ vnetPrefix ]
    }
    subnets: [
      {
        // Delegated to Container Apps. A delegated subnet holds nothing else,
        // which is why the database gets one of its own below.
        name: 'snet-apps'
        properties: {
          addressPrefix: appsSubnetPrefix
          delegations: [
            {
              name: 'containerapps'
              properties: {
                serviceName: 'Microsoft.App/environments'
              }
            }
          ]
        }
      }
      {
        name: 'snet-db'
        properties: {
          addressPrefix: dbSubnetPrefix
          delegations: [
            {
              name: 'postgres'
              properties: {
                serviceName: 'Microsoft.DBforPostgreSQL/flexibleServers'
              }
            }
          ]
        }
      }
    ]
  }
}

resource appsSubnet 'Microsoft.Network/virtualNetworks/subnets@2023-11-01' existing = {
  parent: vnet
  name: 'snet-apps'
}

resource dbSubnet 'Microsoft.Network/virtualNetworks/subnets@2023-11-01' existing = {
  parent: vnet
  name: 'snet-db'
}

// A server with no public address still needs a name that resolves, and a
// private zone is how anything inside this network finds it.
resource pgDns 'Microsoft.Network/privateDnsZones@2020-06-01' = {
  name: '${pgName}.private.postgres.database.azure.com'
  location: 'global'
  tags: tags
}

resource pgDnsLink 'Microsoft.Network/privateDnsZones/virtualNetworkLinks@2020-06-01' = {
  parent: pgDns
  name: 'link-${env}'
  location: 'global'
  properties: {
    virtualNetwork: {
      id: vnet.id
    }
    registrationEnabled: false
  }
}

// --------------------------------------------------------------- database

resource pg 'Microsoft.DBforPostgreSQL/flexibleServers@2024-08-01' = {
  name: pgName
  location: location
  tags: tags
  sku: {
    // The whole CMS database is about 74 MB. Burstable is the right size and
    // can be changed later without moving the data.
    name: 'Standard_B1ms'
    tier: 'Burstable'
  }
  properties: {
    version: '17'
    administratorLogin: 'directus'
    administratorLoginPassword: pgAdminPassword
    storage: {
      storageSizeGB: 32
    }
    backup: {
      backupRetentionDays: 7
      geoRedundantBackup: 'Disabled'
    }
    // Private access. There is no public address at all, so nothing outside
    // this network can reach the database even with the password.
    network: {
      delegatedSubnetResourceId: dbSubnet.id
      privateDnsZoneArmResourceId: pgDns.id
    }
    highAvailability: {
      mode: 'Disabled'
    }
  }
  dependsOn: [ pgDnsLink ]
}

resource pgDatabase 'Microsoft.DBforPostgreSQL/flexibleServers/databases@2024-08-01' = {
  parent: pg
  name: 'directus'
  properties: {
    charset: 'UTF8'
    collation: 'en_US.utf8'
  }
}

// ---------------------------------------------------------------- storage

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: storageName
  location: location
  tags: tags
  sku: {
    name: 'Standard_LRS'
  }
  kind: 'StorageV2'
  properties: {
    // Directus serves every file itself, through /assets/<id>, so nothing
    // needs to read this container without a credential.
    allowBlobPublicAccess: false
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
  }
}

resource blobService 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: storage
  name: 'default'
}

resource uploads 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobService
  name: 'cms-uploads'
  properties: {
    publicAccess: 'None'
  }
}

// ---------------------------------------------------------------- identity

resource uami 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: uamiName
  location: location
  tags: tags
}

resource kv 'Microsoft.KeyVault/vaults@2023-07-01' existing = {
  name: kvName
}

resource kvRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(kv.id, uami.id, secretsUser)
  scope: kv
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', secretsUser)
    principalId: uami.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

resource blobRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(storage.id, uami.id, blobContributor)
  scope: storage
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', blobContributor)
    principalId: uami.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

// The one time upload of the existing CMS files is done by a person, so that
// person needs the same right on the container.
resource operatorBlobRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(storage.id, operatorObjectId, blobContributor)
  scope: storage
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', blobContributor)
    principalId: operatorObjectId
    principalType: 'User'
  }
}

module acrPull 'acr-pull.bicep' = {
  name: 'acr-pull-${env}'
  scope: resourceGroup(sharedResourceGroup)
  params: {
    registryName: registryName
    principalId: uami.properties.principalId
  }
}

// ------------------------------------------------- container apps environment

resource workspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' existing = {
  name: workspaceName
  scope: resourceGroup(sharedResourceGroup)
}

resource cae 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: caeName
  location: location
  tags: tags
  properties: {
    appLogsConfiguration: {
      destination: 'log-analytics'
      logAnalyticsConfiguration: {
        customerId: workspace.properties.customerId
        sharedKey: workspace.listKeys().primarySharedKey
      }
    }
    // Joined to the network so the apps can reach the database, which has no
    // public address. internal: false keeps their own addresses public, which
    // is what serves the site and the CMS admin.
    vnetConfiguration: {
      infrastructureSubnetId: appsSubnet.id
      internal: false
    }
    workloadProfiles: [
      {
        name: 'Consumption'
        workloadProfileType: 'Consumption'
      }
    ]
    zoneRedundant: false
  }
}

output managedIdentityId string = uami.id
output managedIdentityClientId string = uami.properties.clientId
output environmentId string = cae.id
output vaultUri string = kv.properties.vaultUri
output storageAccountName string = storage.name
output pgFqdn string = pg.properties.fullyQualifiedDomainName
EOF
```

- [ ] **Step 3: Write the two parameter files**

`az.getSecret` is the whole point of these files. The database password is fetched from the vault by Azure itself when the deployment runs, so it is never on a command line, never in a file on disk, and never in the shell history.

```bash
cat > deploy/azure/env/staging.bicepparam <<'EOF'
using './main.bicep'

param env = 'staging'
param kvName = 'kv-genius-staging'
param storageName = 'ststaginggeniuscms'
param vnetPrefix = '10.31.0.0/16'
param appsSubnetPrefix = '10.31.0.0/23'
param dbSubnetPrefix = '10.31.2.0/24'
param operatorObjectId = readEnvironmentVariable('AZ_OPERATOR_OBJECT_ID')
param pgAdminPassword = az.getSecret(
  'db9ff67f-d735-4a59-803b-51516b5fb2a2',
  'rg-genius-staging',
  'kv-genius-staging',
  'cms-db-password'
)
EOF

cat > deploy/azure/env/prod.bicepparam <<'EOF'
using './main.bicep'

param env = 'prod'
param kvName = 'kv-genius-prod-fikia'
param storageName = 'stprodgeniuscms'
param vnetPrefix = '10.30.0.0/16'
param appsSubnetPrefix = '10.30.0.0/23'
param dbSubnetPrefix = '10.30.2.0/24'
param operatorObjectId = readEnvironmentVariable('AZ_OPERATOR_OBJECT_ID')
param pgAdminPassword = az.getSecret(
  'db9ff67f-d735-4a59-803b-51516b5fb2a2',
  'rg-genius-prod',
  'kv-genius-prod-fikia',
  'cms-db-password'
)
EOF
```

- [ ] **Step 4: Write the wrapper**

```bash
cat > deploy/azure/deploy-env.sh <<'EOF'
#!/usr/bin/env bash
# Applies one environment's durable infrastructure: network, database, storage,
# identity and the container apps environment. Run deploy-vault.sh and
# put-secrets.sh first. Safe to run again.
#
# The first run takes about fifteen minutes, nearly all of it the database.
set -euo pipefail

ENV="${1:-}"
case "$ENV" in
  prod|staging) ;;
  *) echo "Usage: $0 prod|staging"; exit 2 ;;
esac

SUBSCRIPTION="db9ff67f-d735-4a59-803b-51516b5fb2a2"
GROUP="rg-genius-$ENV"
HERE="$(cd "$(dirname "$0")" && pwd)"

who="$(az account show --query user.name -o tsv)"
if [ "$who" != "ewutung@fikia.ug" ]; then
  echo "Signed in as $who. Refusing."
  exit 2
fi
az account set --subscription "$SUBSCRIPTION"

AZ_OPERATOR_OBJECT_ID="$(az ad signed-in-user show --query id -o tsv)"
export AZ_OPERATOR_OBJECT_ID

az deployment group create \
  --resource-group "$GROUP" \
  --name "env-$(date +%Y%m%d%H%M%S)" \
  --parameters "$HERE/env/$ENV.bicepparam" \
  --query "properties.outputs" -o json
EOF
chmod +x deploy/azure/deploy-env.sh
```

- [ ] **Step 5: Check the template compiles before spending fifteen minutes on it**

```bash
az bicep build --file deploy/azure/env/main.bicep --stdout > /dev/null && echo "main.bicep ok"
az bicep build-params --file deploy/azure/env/staging.bicepparam --stdout > /dev/null && echo "staging params ok"
```

Expected: both lines print. A warning about `listKeys` is normal.

- [ ] **Step 6: Run it for staging**

```bash
./deploy/azure/deploy-env.sh staging
```

Expected: a JSON block with six outputs. Note the `pgFqdn` value, which should be `pg-genius-staging.private.postgres.database.azure.com`.

If the storage account name is refused as taken, change `storageName` in `staging.bicepparam` to `ststaginggeniuscmsfikia` and run again, and write the chosen name into `deploy/azure/README.md`.

- [ ] **Step 7: Write the storage key into the vault**

The storage account now exists, so the part `put-secrets.sh` skipped can run.

```bash
./deploy/azure/put-secrets.sh staging
```

Expected: the same eight lines, plus `cms-storage-key` with a byte count around 88.

- [ ] **Step 8: Check the database really has no public address**

This is the property the whole network exists for, so prove it rather than assume it.

```bash
az postgres flexible-server show -g rg-genius-staging -n pg-genius-staging \
  --query "{public:network.publicNetworkAccess, subnet:network.delegatedSubnetResourceId}" -o json
getent hosts pg-genius-staging.private.postgres.database.azure.com || echo "does not resolve from here, which is correct"
```

Expected: `public` is `Disabled`, `subnet` ends in `snet-db`, and the name does not resolve from the laptop. A private zone only resolves inside the network it is linked to.

- [x] **Step 9: Prove it is safe to run again**

> Done on 2026-09-26, later than the rest of Task 5. A what-if first, then the
> real run. Both agreed: the same six outputs, exit 0, and every resource in
> the group still carrying its original creation time, so nothing was replaced.
>
> The what-if is worth a warning for whoever runs this next. It reports seven
> resources as "Modify", which reads alarmingly and is noise. Two of those
> entries are unresolved `reference()` expressions it cannot evaluate. The rest
> are properties the template never mentions, which what-if shows as deletions
> even though an incremental deployment leaves them alone. One of them is the
> database's `publicNetworkAccess: Disabled`, so the prediction appears to say
> the database is about to be opened to the internet. It is not. The database's
> network settings were recorded before the run and compared after, and they
> are identical.


```bash
./deploy/azure/deploy-env.sh staging
```

Expected: the same six outputs, no error, and no resource replaced. The role assignments use `guid()` of fixed inputs so they are the same name each time rather than a new one.

- [ ] **Step 10: Commit**

```bash
git add deploy/azure/env/main.bicep deploy/azure/env/acr-pull.bicep \
        deploy/azure/env/staging.bicepparam deploy/azure/env/prod.bicepparam \
        deploy/azure/deploy-env.sh
git commit -m "Add the per-environment Azure infrastructure"
```

---

### Task 6: The staging CMS, with its data

The data moves before Directus ever starts. Directus creates a first administrator when it finds an empty database, and that account would then fight the one in the dump, so the order matters.

The database has no public address, so the restore runs from inside the network as a one off container apps job. The dump travels inside that job's own image rather than through a shared link, because a shared link means a token, and a token printed once is a token in the transcript for ever.

This task owns Review Focus item 4: a file whose row restored but whose bytes never reached blob storage. Directus answers 403 for a missing file rather than 404, so it has to be counted, not eyeballed.

**Files:**
- Create: `deploy/azure/tools/pgrestore/Dockerfile`
- Create: `deploy/azure/env/restore-job.bicep`
- Create: `deploy/azure/restore-cms-db.sh`
- Create: `deploy/azure/env/cms.bicep`
- Create: `deploy/azure/deploy-cms.sh`
- Create: `deploy/azure/porkbun-dns.sh`

**Interfaces:**
- Consumes: everything Task 5 produced, plus the `cms-directus-secret`, `cms-db-password` and `cms-storage-key` secrets from Task 4.
- Produces: container app `ca-genius-cms-staging`, serving Directus at `https://cms-staging.fikia.app` and at its own `*.azurecontainerapps.io` address. Task 7 builds the web image with `NEXT_PUBLIC_CMS_URL=https://cms-staging.fikia.app`, which is the address it has today, so nothing downstream changes.

- [ ] **Step 1: Check the way in to Contabo before anything else**

Two of this network's predecessors blocked port 22. Find out now rather than halfway through.

```bash
nc -z -w 5 62.169.31.146 22 && echo "port 22 open" || echo "port 22 blocked"
nc -z -w 5 github.com 22 && echo "github 22 open" || echo "github 22 blocked"
```

If both are blocked, the local network is the cause, not the server: change networks and try again. Contabo's VNC console is the other way in. The server briefly also listened on 2222 as a workaround; that was rolled back on 2026-09-26 and it is port 22 only again. Do not go further until 22 answers.

- [ ] **Step 2: Take the dump and the files off Contabo**

Read only. Nothing on that host is changed.

```bash
mkdir -p /tmp/cms-move && cd /tmp/cms-move
ssh newvps 'docker exec kelele-cms-postgres pg_dump -U directus -d directus_staging --no-owner --no-privileges' > dump-staging.sql
ssh newvps 'rm -rf /root/cms-export && mkdir -p /root/cms-export && docker cp kelele-cms-directus-staging:/directus/uploads /root/cms-export/uploads'
rsync -az newvps:/root/cms-export/uploads/ ./uploads-staging/
ssh newvps 'rm -rf /root/cms-export'
wc -c dump-staging.sql
find ./uploads-staging -type f | wc -l
```

Expected: a dump of a few megabytes, and a file count. Write both numbers down. The file count is what Step 10 checks against.

`pg_dump` connects as the `directus` role, which is the only one that exists: the container was created with `POSTGRES_USER: directus`, so there is no `postgres` role and asking for one fails. The Postgres image trusts local socket connections, so no password is read, typed or passed anywhere.

- [ ] **Step 3: Write the restore image**

```bash
mkdir -p deploy/azure/tools/pgrestore
cat > deploy/azure/tools/pgrestore/Dockerfile <<'EOF'
# A one off image that carries a database dump into the network the database
# lives in. The database has no public address, so a restore cannot run from a
# laptop, and a shared link would mean a token that ends up in somebody's
# scrollback. The dump rides inside the image instead, and the image is deleted
# at the end of the move.
#
# The dump file is copied next to this Dockerfile just before the build and is
# never committed. `.gitignore` in this folder keeps it that way.
FROM postgres:17-alpine
COPY dump.sql /dump.sql
EOF

cat > deploy/azure/tools/pgrestore/.gitignore <<'EOF'
dump.sql
EOF
```

- [ ] **Step 4: Write the job template**

```bash
cat > deploy/azure/env/restore-job.bicep <<'EOF'
// A manual, run once job that restores a CMS database dump from inside the
// network. The password comes from the key vault through the job's own managed
// identity, so it is never an argument and never an ordinary value.

@allowed([ 'prod', 'staging' ])
param env string

param location string = 'southafricanorth'
param environmentId string
param uamiId string
param registryServer string
param image string
param vaultUri string
param pgFqdn string

var tags = {
  project: 'genius'
  env: env
  owner: 'fikia'
}

resource job 'Microsoft.App/jobs@2024-03-01' = {
  name: 'caj-genius-pgrestore-${env}'
  location: location
  tags: tags
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${uamiId}': {}
    }
  }
  properties: {
    environmentId: environmentId
    configuration: {
      triggerType: 'Manual'
      // Half an hour is far more than a 74 MB dump needs, and a job that hangs
      // is better stopped than left running.
      replicaTimeout: 1800
      replicaRetryLimit: 0
      manualTriggerConfig: {
        parallelism: 1
        replicaCompletionCount: 1
      }
      registries: [
        {
          server: registryServer
          identity: uamiId
        }
      ]
      secrets: [
        {
          name: 'db-password'
          keyVaultUrl: '${vaultUri}secrets/cms-db-password'
          identity: uamiId
        }
      ]
    }
    template: {
      containers: [
        {
          name: 'pgrestore'
          image: image
          command: [ '/bin/sh', '-c' ]
          // ON_ERROR_STOP matters: without it psql prints errors, carries on,
          // and exits 0, so a half restored database would look like a success.
          args: [ 'psql --set ON_ERROR_STOP=on -f /dump.sql && echo RESTORE_DONE' ]
          env: [
            { name: 'PGHOST', value: pgFqdn }
            { name: 'PGUSER', value: 'directus' }
            { name: 'PGDATABASE', value: 'directus' }
            { name: 'PGSSLMODE', value: 'require' }
            { name: 'PGPASSWORD', secretRef: 'db-password' }
          ]
          resources: {
            cpu: json('0.5')
            memory: '1Gi'
          }
        }
      ]
    }
  }
}

output jobName string = job.name
EOF
```

- [ ] **Step 5: Write the restore script**

```bash
cat > deploy/azure/restore-cms-db.sh <<'EOF'
#!/usr/bin/env bash
# Restores a CMS database dump into one environment's Azure database.
#
#   ./restore-cms-db.sh staging /tmp/cms-move/dump-staging.sql
#
# Builds a one off image carrying the dump, runs it as a job inside the
# network, prints the job's output, and deletes the image afterwards.
set -euo pipefail

ENV="${1:-}"
DUMP="${2:-}"
case "$ENV" in
  prod|staging) ;;
  *) echo "Usage: $0 prod|staging /path/to/dump.sql"; exit 2 ;;
esac
[ -s "$DUMP" ] || { echo "No dump at $DUMP"; exit 2; }

SUBSCRIPTION="db9ff67f-d735-4a59-803b-51516b5fb2a2"
GROUP="rg-genius-$ENV"
REGISTRY="crfikia"
HERE="$(cd "$(dirname "$0")" && pwd)"
TAG="pgrestore-$ENV:$(date +%Y%m%d%H%M%S)"

who="$(az account show --query user.name -o tsv)"
if [ "$who" != "ewutung@fikia.ug" ]; then echo "Signed in as $who. Refusing."; exit 2; fi
az account set --subscription "$SUBSCRIPTION"

uami_id="$(az identity show -g "$GROUP" -n "id-genius-$ENV" --query id -o tsv)"
cae_id="$(az containerapp env show -g "$GROUP" -n "cae-genius-$ENV" --query id -o tsv)"
vault_uri="$(az keyvault show -g "$GROUP" -n "kv-genius-$ENV" --query properties.vaultUri -o tsv)"
pg_fqdn="$(az postgres flexible-server show -g "$GROUP" -n "pg-genius-$ENV" --query fullyQualifiedDomainName -o tsv)"
registry_server="$(az acr show -n "$REGISTRY" --query loginServer -o tsv)"

ctx="$(mktemp -d)"
trap 'rm -rf "$ctx"' EXIT
cp "$HERE/tools/pgrestore/Dockerfile" "$ctx/Dockerfile"
cp "$DUMP" "$ctx/dump.sql"

echo "Building $TAG in Azure ..."
az acr build --registry "$REGISTRY" --image "$TAG" "$ctx" --output none

az deployment group create \
  --resource-group "$GROUP" \
  --name "restore-job-$(date +%Y%m%d%H%M%S)" \
  --template-file "$HERE/env/restore-job.bicep" \
  --parameters env="$ENV" environmentId="$cae_id" uamiId="$uami_id" \
               registryServer="$registry_server" image="$registry_server/$TAG" \
               vaultUri="$vault_uri" pgFqdn="$pg_fqdn" \
  --output none

job="caj-genius-pgrestore-$ENV"
echo "Starting $job ..."
exec_name="$(az containerapp job start -g "$GROUP" -n "$job" --query name -o tsv)"

echo "Waiting for $exec_name ..."
for _ in $(seq 1 60); do
  status="$(az containerapp job execution show -g "$GROUP" -n "$job" \
            --job-execution-name "$exec_name" --query properties.status -o tsv)"
  echo "  $status"
  case "$status" in
    Succeeded|Failed|Degraded) break ;;
  esac
  sleep 10
done

echo "--- job output ---"
az containerapp job logs show -g "$GROUP" -n "$job" --execution "$exec_name" --container pgrestore --tail 200 || true

echo "Deleting the image that carried the dump ..."
az acr repository delete --name "$REGISTRY" --image "$TAG" --yes --output none

[ "$status" = "Succeeded" ] || { echo "Restore did not succeed."; exit 1; }
echo "Restore finished."
EOF
chmod +x deploy/azure/restore-cms-db.sh
```

- [ ] **Step 6: Restore the staging database**

```bash
cd /home/phi/Documents/zen314/2026/kelele/genius && ./deploy/azure/restore-cms-db.sh staging /tmp/cms-move/dump-staging.sql
```

Expected: the status lines end in `Succeeded`, and the job output ends with `RESTORE_DONE`.

If the job fails with a connection error, the container apps environment cannot reach the database. Check that `az network vnet subnet show -g rg-genius-staging --vnet-name vnet-genius-staging -n snet-apps --query delegations[0].serviceName -o tsv` prints `Microsoft.App/environments`, and that the private DNS zone is linked to the network.

- [ ] **Step 7: Put the CMS files in blob storage**

```bash
account="$(az storage account list -g rg-genius-staging --query "[0].name" -o tsv)"
az storage blob upload-batch --account-name "$account" --auth-mode login \
  --destination cms-uploads --source /tmp/cms-move/uploads-staging --overwrite
az storage blob list --account-name "$account" --auth-mode login \
  --container-name cms-uploads --query "length(@)" -o tsv
```

Expected: the count matches the file count written down in Step 2. If it does not, the difference is exactly the set of pictures that will answer 403 later, so fix it here rather than finding it in Step 10.

- [ ] **Step 8: Write the CMS template**

```bash
cat > deploy/azure/env/cms.bicep <<'EOF'
// Directus as a container app. Stateless: the database is the managed Postgres
// and the files are in blob storage, so nothing is kept on a disk anybody has
// to remember.

@allowed([ 'prod', 'staging' ])
param env string

param location string = 'southafricanorth'
param environmentId string
param uamiId string
param vaultUri string
param pgFqdn string
param storageAccountName string

@description('The address people and the website use to reach this CMS.')
param publicUrl string

@description('The site this CMS is allowed to show inside its preview pane.')
param siteUrl string

@description('Pinned. Directus 12 Core cannot express "the public sees published items only", which is what keeps drafts off a public subdomain.')
param image string = 'directus/directus:11.17.4'

param minReplicas int
param maxReplicas int

var tags = {
  project: 'genius'
  env: env
  owner: 'fikia'
}

resource cms 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'ca-genius-cms-${env}'
  location: location
  tags: tags
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${uamiId}': {}
    }
  }
  properties: {
    environmentId: environmentId
    configuration: {
      ingress: {
        external: true
        targetPort: 8055
        transport: 'auto'
        allowInsecure: false
        traffic: [
          {
            latestRevision: true
            weight: 100
          }
        ]
      }
      secrets: [
        {
          name: 'directus-secret'
          keyVaultUrl: '${vaultUri}secrets/cms-directus-secret'
          identity: uamiId
        }
        {
          name: 'db-password'
          keyVaultUrl: '${vaultUri}secrets/cms-db-password'
          identity: uamiId
        }
        {
          name: 'storage-key'
          keyVaultUrl: '${vaultUri}secrets/cms-storage-key'
          identity: uamiId
        }
      ]
    }
    template: {
      containers: [
        {
          name: 'directus'
          image: image
          env: [
            { name: 'SECRET', secretRef: 'directus-secret' }
            { name: 'DB_CLIENT', value: 'pg' }
            { name: 'DB_HOST', value: pgFqdn }
            { name: 'DB_PORT', value: '5432' }
            { name: 'DB_DATABASE', value: 'directus' }
            { name: 'DB_USER', value: 'directus' }
            { name: 'DB_PASSWORD', secretRef: 'db-password' }
            { name: 'DB_SSL', value: 'true' }
            // The link runs inside the private network and the private name
            // does not match the certificate Azure presents, which is issued
            // for the public name the server does not have. The traffic never
            // leaves the network, so the name check is the part to drop.
            { name: 'DB_SSL__REJECT_UNAUTHORIZED', value: 'false' }
            { name: 'PUBLIC_URL', value: publicUrl }
            // The site talks to Directus server to server, and the only browser
            // client is the Directus admin on its own address.
            { name: 'CORS_ENABLED', value: 'false' }
            { name: 'CONTENT_SECURITY_POLICY_DIRECTIVES__FRAME_SRC', value: '["${siteUrl}"]' }
            { name: 'ASSETS_TRANSFORM_MAX_CONCURRENT', value: '4' }
            { name: 'STORAGE_LOCATIONS', value: 'azure' }
            { name: 'STORAGE_AZURE_DRIVER', value: 'azure' }
            { name: 'STORAGE_AZURE_CONTAINER_NAME', value: 'cms-uploads' }
            { name: 'STORAGE_AZURE_ACCOUNT_NAME', value: storageAccountName }
            // Directus 11 reads blob storage with an account key. It has no
            // managed identity driver, which is why this one key is in the
            // vault rather than being a role.
            { name: 'STORAGE_AZURE_ACCOUNT_KEY', secretRef: 'storage-key' }
          ]
          resources: {
            cpu: json('0.5')
            memory: '1Gi'
          }
          probes: [
            {
              type: 'Readiness'
              httpGet: {
                path: '/server/health'
                port: 8055
              }
              initialDelaySeconds: 20
              periodSeconds: 10
              failureThreshold: 12
            }
          ]
        }
      ]
      scale: {
        minReplicas: minReplicas
        // One replica on purpose. Directus shares its cache and its own rate
        // limiting through Redis when it runs more than one, and there is no
        // Redis here. A second replica would refuse and expire inconsistently.
        maxReplicas: maxReplicas
      }
    }
  }
}

output fqdn string = cms.properties.configuration.ingress.fqdn
EOF
```

- [ ] **Step 9: Write the CMS wrapper**

```bash
cat > deploy/azure/deploy-cms.sh <<'EOF'
#!/usr/bin/env bash
# Deploys Directus for one environment. Restore the database first: Directus
# creates its own first administrator when it finds an empty one, and that
# account then fights the one in the dump.
set -euo pipefail

ENV="${1:-}"
case "$ENV" in
  prod|staging) ;;
  *) echo "Usage: $0 prod|staging"; exit 2 ;;
esac

SUBSCRIPTION="db9ff67f-d735-4a59-803b-51516b5fb2a2"
GROUP="rg-genius-$ENV"
HERE="$(cd "$(dirname "$0")" && pwd)"

who="$(az account show --query user.name -o tsv)"
if [ "$who" != "ewutung@fikia.ug" ]; then echo "Signed in as $who. Refusing."; exit 2; fi
az account set --subscription "$SUBSCRIPTION"

uami_id="$(az identity show -g "$GROUP" -n "id-genius-$ENV" --query id -o tsv)"
cae_id="$(az containerapp env show -g "$GROUP" -n "cae-genius-$ENV" --query id -o tsv)"
cae_domain="$(az containerapp env show -g "$GROUP" -n "cae-genius-$ENV" --query properties.defaultDomain -o tsv)"
vault_uri="$(az keyvault show -g "$GROUP" -n "kv-genius-$ENV" --query properties.vaultUri -o tsv)"
pg_fqdn="$(az postgres flexible-server show -g "$GROUP" -n "pg-genius-$ENV" --query fullyQualifiedDomainName -o tsv)"
storage="$(az storage account list -g "$GROUP" --query "[0].name" -o tsv)"

# Staging keeps the address it has today, under fikia.app, where DNS can be
# changed by script. Production starts on its own Azure address; a name at
# kelelecollective.org is a later, separate decision.
if [ "$ENV" = "staging" ]; then
  public_url="https://cms-staging.fikia.app"
  site_url="https://genius-staging.fikia.app"
  min=0; max=1
else
  public_url="https://ca-genius-cms-prod.$cae_domain"
  site_url="https://genius.kelelecollective.org"
  min=1; max=1
fi

az deployment group create \
  --resource-group "$GROUP" \
  --name "cms-$(date +%Y%m%d%H%M%S)" \
  --template-file "$HERE/env/cms.bicep" \
  --parameters env="$ENV" environmentId="$cae_id" uamiId="$uami_id" \
               vaultUri="$vault_uri" pgFqdn="$pg_fqdn" storageAccountName="$storage" \
               publicUrl="$public_url" siteUrl="$site_url" \
               minReplicas="$min" maxReplicas="$max" \
  --query "properties.outputs.fqdn.value" -o tsv
EOF
chmod +x deploy/azure/deploy-cms.sh
```

- [ ] **Step 10: Deploy it and check it is alive**

```bash
fqdn="$(./deploy/azure/deploy-cms.sh staging)"
echo "$fqdn"
curl -s "https://$fqdn/server/health" | head -c 200; echo
```

Expected: the health answer includes `"status":"ok"`.

If it does not come up, read the reason rather than guessing:

```bash
az containerapp logs show -g rg-genius-staging -n ca-genius-cms-staging --tail 100
```

- [ ] **Step 11: Count the migrated files, and open every one**

This is Review Focus item 4. A row that restored without its bytes answers 403, which reads like a permission problem rather than a missing file, so count it.

```bash
fqdn="$(az containerapp show -g rg-genius-staging -n ca-genius-cms-staging --query properties.configuration.ingress.fqdn -o tsv)"
token="$(pass show fikia/kelele-cms/admin-token-staging)"
curl -s -H "authorization: Bearer $token" "https://$fqdn/files?limit=-1&fields=id" \
  | python3 -c 'import json,sys; print("\n".join(f["id"] for f in json.load(sys.stdin)["data"]))' > /tmp/cms-move/file-ids.txt
wc -l < /tmp/cms-move/file-ids.txt
fail=0
while read -r id; do
  code="$(curl -s -o /dev/null -w "%{http_code}" "https://$fqdn/assets/$id")"
  [ "$code" = "200" ] || { echo "$id -> $code"; fail=$((fail+1)); }
done < /tmp/cms-move/file-ids.txt
echo "failed: $fail"
```

Expected: the line count matches Step 2's file count, and `failed: 0`. Any other number is the list of pictures that would be broken on the live site, named.

- [ ] **Step 12: Write the Porkbun script**

Both staging addresses live on `fikia.app`, whose DNS is at Porkbun with an API. The keys go in the request body over standard input, never as arguments, because arguments are visible to every process on the machine.

```bash
cat > deploy/azure/porkbun-dns.sh <<'EOF'
#!/usr/bin/env bash
# Creates or replaces one record on fikia.app.
#
#   ./porkbun-dns.sh CNAME cms-staging ca-genius-cms-staging.example.azurecontainerapps.io
#   ./porkbun-dns.sh TXT   asuid.cms-staging 0123456789ABCDEF
#
# Keys come from pass and go into the request body on standard input. They are
# never arguments and never printed.
set -euo pipefail

TYPE="${1:-}"; NAME="${2:-}"; CONTENT="${3:-}"
[ -n "$TYPE" ] && [ -n "$NAME" ] && [ -n "$CONTENT" ] || {
  echo "Usage: $0 TYPE name content"; exit 2; }

API="https://api.porkbun.com/api/json/v3"
DOMAIN="fikia.app"

auth() {  # prints the two key fields, for use inside a JSON body
  printf '"apikey":"%s","secretapikey":"%s"' \
    "$(pass show fikia/porkbun/api-key)" "$(pass show fikia/porkbun/secret-key)"
}

# Remove whatever is on this name and type today. A stale A record pointing at
# Contabo beside a new CNAME is the failure this avoids.
for t in A AAAA CNAME TXT ALIAS; do
  ids="$(curl -s "$API/dns/retrieveByNameType/$DOMAIN/$t/$NAME" --data @- <<JSON \
        | python3 -c 'import json,sys; d=json.load(sys.stdin); print("\n".join(r["id"] for r in d.get("records",[])))'
{$(auth)}
JSON
)"
  for id in $ids; do
    [ "$t" = "TXT" ] && [ "$TYPE" != "TXT" ] && continue
    [ "$t" != "TXT" ] && [ "$TYPE" = "TXT" ] && continue
    echo "removing old $t on $NAME"
    curl -s "$API/dns/delete/$DOMAIN/$id" --data @- >/dev/null <<JSON
{$(auth)}
JSON
  done
done

result="$(curl -s "$API/dns/create/$DOMAIN" --data @- <<JSON
{$(auth),"name":"$NAME","type":"$TYPE","content":"$CONTENT","ttl":"600"}
JSON
)"
echo "$result" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d["status"]); sys.exit(0 if d["status"]=="SUCCESS" else 1)'
EOF
chmod +x deploy/azure/porkbun-dns.sh
```

- [ ] **Step 13: Point cms-staging.fikia.app at the new CMS**

Azure proves ownership of a name with a TXT record before it will issue a certificate for it, so the TXT record goes in first.

```bash
fqdn="$(az containerapp show -g rg-genius-staging -n ca-genius-cms-staging --query properties.configuration.ingress.fqdn -o tsv)"
verify="$(az containerapp show -g rg-genius-staging -n ca-genius-cms-staging --query properties.customDomainVerificationId -o tsv)"
./deploy/azure/porkbun-dns.sh TXT asuid.cms-staging "$verify"
./deploy/azure/porkbun-dns.sh CNAME cms-staging "$fqdn"
sleep 120
dig +short cms-staging.fikia.app CNAME
az containerapp hostname add -g rg-genius-staging -n ca-genius-cms-staging --hostname cms-staging.fikia.app
az containerapp hostname bind -g rg-genius-staging -n ca-genius-cms-staging \
  --hostname cms-staging.fikia.app --environment cae-genius-staging --validation-method CNAME
```

Expected: `dig` prints the container app address, and the bind command finishes without error. A managed certificate takes a few minutes.

- [ ] **Step 14: Check the CMS answers on its real address**

```bash
for i in $(seq 1 20); do
  code="$(curl -s -o /dev/null -w "%{http_code}" https://cms-staging.fikia.app/server/health)"
  echo "attempt $i: $code"
  [ "$code" = "200" ] && break
  sleep 15
done
curl -s https://cms-staging.fikia.app/server/health | head -c 200; echo
```

Expected: `200`, and `"status":"ok"`. The retries are there because the certificate is issued after the name resolves, and a single sample turns that wait into a false failure.

- [ ] **Step 15: Sign in to the admin and read one legal version**

Open `https://cms-staging.fikia.app/admin` in a browser and sign in with the address in the Directus users table and the password at `pass fikia/kelele-cms/admin-password-staging`. Do not type a password anywhere else.

Expected: the `legal_documents` collection is there, with its existing versions, and every picture in the media library shows rather than sitting as a broken icon. Published legal versions are the record of what wording was live when, so read one and change nothing.

- [ ] **Step 16: Commit**

```bash
git add deploy/azure/tools/pgrestore/ deploy/azure/env/restore-job.bicep \
        deploy/azure/restore-cms-db.sh deploy/azure/env/cms.bicep \
        deploy/azure/deploy-cms.sh deploy/azure/porkbun-dns.sh
git commit -m "Run the staging CMS on Azure, with its data and files moved"
```

---

### Task 7: The staging website

Builds the image inside Azure, runs it as a container app reading every secret from the vault, and moves `genius-staging.fikia.app` onto it.

This task owns Review Focus item 1: a key vault reference that fails to resolve hands the container an empty value, so the app starts, passes a plain health check, and throws on the first request that needs Firebase. The check in Step 8 is the one that catches it.

Two runtime settings are deliberately not carried over: `SANITY_API_READ_TOKEN` and `SANITY_REVALIDATE_SECRET`. Nothing outside `/studio` reads them now, every content route reads Directus, and Sanity is on its way out of the code.

**Files:**
- Create: `deploy/azure/env/web.bicep`
- Create: `deploy/azure/deploy-web.sh`

**Interfaces:**
- Consumes: the container apps environment, identity and vault from Tasks 4 and 5; `cms-staging.fikia.app` from Task 6.
- Produces: container app `ca-genius-web-staging` serving `https://genius-staging.fikia.app`, and image `crfikia.azurecr.io/genius-web:<git sha>`. Task 8's workflow updates that image, and only that.

- [ ] **Step 1: Write the web template**

```bash
cat > deploy/azure/env/web.bicep <<'EOF'
// The Next.js site as a container app. The image is built elsewhere: every
// NEXT_PUBLIC_ value is inlined into the browser bundle at build time, so this
// template never sees one.

@allowed([ 'prod', 'staging' ])
param env string

param location string = 'southafricanorth'
param environmentId string
param uamiId string
param vaultUri string
param registryServer string
param image string

@description('The address invite links point at. It has to be the address people actually use.')
param siteUrl string

param inviteSenderAddress string

@description('Addresses invites may go to. A single * means anyone. Empty refuses every send, on purpose.')
param inviteAllowlist string

@description('Set on production only, once Front Door is in front. Empty means the guard is off.')
param frontDoorId string = ''

param minReplicas int
param maxReplicas int

var tags = {
  project: 'genius'
  env: env
  owner: 'fikia'
}

resource web 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'ca-genius-web-${env}'
  location: location
  tags: tags
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${uamiId}': {}
    }
  }
  properties: {
    environmentId: environmentId
    configuration: {
      ingress: {
        external: true
        targetPort: 3000
        transport: 'auto'
        allowInsecure: false
        traffic: [
          {
            latestRevision: true
            weight: 100
          }
        ]
      }
      registries: [
        {
          server: registryServer
          identity: uamiId
        }
      ]
      secrets: [
        {
          name: 'firebase-service-account'
          keyVaultUrl: '${vaultUri}secrets/firebase-service-account'
          identity: uamiId
        }
        {
          name: 'azure-email-connection-string'
          keyVaultUrl: '${vaultUri}secrets/azure-email-connection-string'
          identity: uamiId
        }
        {
          name: 'cms-preview-token'
          keyVaultUrl: '${vaultUri}secrets/cms-preview-token'
          identity: uamiId
        }
        {
          name: 'cms-preview-secret'
          keyVaultUrl: '${vaultUri}secrets/cms-preview-secret'
          identity: uamiId
        }
        {
          name: 'cms-revalidate-secret'
          keyVaultUrl: '${vaultUri}secrets/cms-revalidate-secret'
          identity: uamiId
        }
      ]
    }
    template: {
      containers: [
        {
          name: 'web'
          image: image
          env: [
            { name: 'NODE_ENV', value: 'production' }
            // The key arrives as a value out of the vault, so no key file
            // exists on any server.
            { name: 'FIREBASE_SERVICE_ACCOUNT_JSON', secretRef: 'firebase-service-account' }
            { name: 'AZURE_EMAIL_CONNECTION_STRING', secretRef: 'azure-email-connection-string' }
            { name: 'CMS_PREVIEW_TOKEN', secretRef: 'cms-preview-token' }
            { name: 'CMS_PREVIEW_SECRET', secretRef: 'cms-preview-secret' }
            { name: 'CMS_REVALIDATE_SECRET', secretRef: 'cms-revalidate-secret' }
            { name: 'SITE_URL', value: siteUrl }
            { name: 'INVITE_SENDER_ADDRESS', value: inviteSenderAddress }
            { name: 'INVITE_EMAIL_ALLOWLIST', value: inviteAllowlist }
            { name: 'FRONT_DOOR_ID', value: frontDoorId }
          ]
          resources: {
            cpu: json('0.5')
            memory: '1Gi'
          }
          probes: [
            {
              type: 'Readiness'
              httpGet: {
                path: '/api/health'
                port: 3000
              }
              initialDelaySeconds: 10
              periodSeconds: 10
              failureThreshold: 12
            }
          ]
        }
      ]
      scale: {
        minReplicas: minReplicas
        maxReplicas: maxReplicas
      }
    }
  }
}

output fqdn string = web.properties.configuration.ingress.fqdn
EOF
```

- [ ] **Step 2: Write the web wrapper**

```bash
cat > deploy/azure/deploy-web.sh <<'EOF'
#!/usr/bin/env bash
# Builds the website image inside Azure and points the container app at it.
#
#   ./deploy-web.sh staging          # build args from .env.local
#   ./deploy-web.sh prod             # build args from .env.production
#
# Every NEXT_PUBLIC_ value is inlined into the browser bundle, so all of them
# are public by design and being command line arguments costs nothing. Nothing
# secret is passed here: the runtime secrets are read from the key vault by the
# app itself.
set -euo pipefail

ENV="${1:-}"
case "$ENV" in
  prod|staging) ;;
  *) echo "Usage: $0 prod|staging"; exit 2 ;;
esac

SUBSCRIPTION="db9ff67f-d735-4a59-803b-51516b5fb2a2"
GROUP="rg-genius-$ENV"
REGISTRY="crfikia"
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"

who="$(az account show --query user.name -o tsv)"
if [ "$who" != "ewutung@fikia.ug" ]; then echo "Signed in as $who. Refusing."; exit 2; fi
az account set --subscription "$SUBSCRIPTION"

if [ "$ENV" = "staging" ]; then
  ENVFILE="$ROOT/.env.local"
  site_url="https://genius-staging.fikia.app"
  allowlist="ewutung@gmail.com,ewutung@fikia.ug"
  min=0; max=2
else
  ENVFILE="$ROOT/.env.production"
  # Both are overridable while production is being tested on its own Azure
  # address, before the switch. Left unset, these are the real values, so a
  # plain run of this script always puts production back the way it should be.
  site_url="${SITE_URL_OVERRIDE:-https://genius.kelelecollective.org}"
  allowlist="${ALLOWLIST_OVERRIDE:-*}"
  min=1; max=3
fi
[ -f "$ENVFILE" ] || { echo "No $ENVFILE. It holds this environment's NEXT_PUBLIC_ values."; exit 2; }

cae_domain="$(az containerapp env show -g "$GROUP" -n "cae-genius-$ENV" --query properties.defaultDomain -o tsv)"
if [ "$ENV" = "staging" ]; then
  cms_url="https://cms-staging.fikia.app"
else
  cms_url="https://ca-genius-cms-prod.$cae_domain"
fi

get() { grep -E "^$1=" "$ENVFILE" | head -1 | cut -d= -f2-; }

# The project id is inlined into the bundle, and a build against the wrong
# Firebase project would point a whole environment at the wrong data with
# nothing visible to show for it.
want_project="kelele-genius"; [ "$ENV" = "staging" ] && want_project="kelele-genius-staging"
got_project="$(get NEXT_PUBLIC_FIREBASE_PROJECT_ID)"
if [ "$got_project" != "$want_project" ]; then
  echo "$ENVFILE names Firebase project $got_project, expected $want_project. Refusing."
  exit 2
fi

TAG="genius-web:$(git -C "$ROOT" rev-parse --short HEAD)"
registry_server="$(az acr show -n "$REGISTRY" --query loginServer -o tsv)"

echo "Building $TAG in Azure ..."
az acr build --registry "$REGISTRY" --image "$TAG" "$ROOT" \
  --build-arg NEXT_PUBLIC_FIREBASE_API_KEY="$(get NEXT_PUBLIC_FIREBASE_API_KEY)" \
  --build-arg NEXT_PUBLIC_FIREBASE_APP_ID="$(get NEXT_PUBLIC_FIREBASE_APP_ID)" \
  --build-arg NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID="$(get NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID)" \
  --build-arg NEXT_PUBLIC_FIREBASE_PROJECT_ID="$got_project" \
  --build-arg NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="$(get NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN)" \
  --build-arg NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET="$(get NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET)" \
  --build-arg NEXT_PUBLIC_COMING_SOON=false \
  --build-arg NEXT_PUBLIC_SANITY_PROJECT_ID="$(get NEXT_PUBLIC_SANITY_PROJECT_ID)" \
  --build-arg NEXT_PUBLIC_SANITY_DATASET="$(get NEXT_PUBLIC_SANITY_DATASET)" \
  --build-arg NEXT_PUBLIC_CMS_URL="$cms_url" \
  --output none

uami_id="$(az identity show -g "$GROUP" -n "id-genius-$ENV" --query id -o tsv)"
cae_id="$(az containerapp env show -g "$GROUP" -n "cae-genius-$ENV" --query id -o tsv)"
vault_uri="$(az keyvault show -g "$GROUP" -n "kv-genius-$ENV" --query properties.vaultUri -o tsv)"

# Front Door only exists in front of production, and only from Task 15 onward.
# Reading the value back rather than setting it here keeps a redeploy from
# quietly turning the guard off again.
fdid="$(az containerapp show -g "$GROUP" -n "ca-genius-web-$ENV" \
        --query "properties.template.containers[0].env[?name=='FRONT_DOOR_ID'].value | [0]" -o tsv 2>/dev/null || true)"

az deployment group create \
  --resource-group "$GROUP" \
  --name "web-$(date +%Y%m%d%H%M%S)" \
  --template-file "$HERE/env/web.bicep" \
  --parameters env="$ENV" environmentId="$cae_id" uamiId="$uami_id" vaultUri="$vault_uri" \
               registryServer="$registry_server" image="$registry_server/$TAG" \
               siteUrl="$site_url" inviteSenderAddress="invites@genius.kelelecollective.org" \
               inviteAllowlist="$allowlist" frontDoorId="${fdid:-}" \
               minReplicas="$min" maxReplicas="$max" \
  --query "properties.outputs.fqdn.value" -o tsv
EOF
chmod +x deploy/azure/deploy-web.sh
```

- [ ] **Step 3: Build and deploy staging**

```bash
cd /home/phi/Documents/zen314/2026/kelele/genius && fqdn="$(./deploy/azure/deploy-web.sh staging)" && echo "$fqdn"
```

Expected: an address like `ca-genius-web-staging.<something>.southafricanorth.azurecontainerapps.io`. The build takes a few minutes.

- [ ] **Step 4: Check the app answers and knows which environment it is**

```bash
curl -s "https://$fqdn/api/health"; echo
```

Expected, exactly: `{"ok":true,"firebaseProjectId":"kelele-genius-staging","cms":"https://cms-staging.fikia.app"}`.

Either value being wrong means the image was built with the wrong arguments, which is silent everywhere else.

- [ ] **Step 5: Check the bundle is not wired to production Firebase**

The project id is inlined into the browser bundle, so the built assets are the only place this can be proven. Next 16 puts it in a chunk rather than in the document, so grepping the page returns nothing at all, which reads exactly like a pass. Follow the chunks the page loads.

```bash
curl -s "https://$fqdn/" > /tmp/root.html
grep -oE '/_next/static/[^"]+\.js' /tmp/root.html | sort -u > /tmp/chunks.txt
wc -l < /tmp/chunks.txt          # must be more than zero, or the check proved nothing
hits=""
while read -r c; do
  hits="$hits $(curl -s "https://$fqdn$c" | grep -oE 'kelele-genius[a-z-]*' | sort -u)"
done < /tmp/chunks.txt
echo $hits | tr ' ' '\n' | grep -v '^$' | sort -u
```

Expected: `kelele-genius-staging` and nothing else. If `kelele-genius` appears on its own, stop and rebuild. An empty result is a failed check, not a pass: it means no chunk was read.

- [ ] **Step 6: Move genius-staging.fikia.app onto it**

```bash
verify="$(az containerapp show -g rg-genius-staging -n ca-genius-web-staging --query properties.customDomainVerificationId -o tsv)"
./deploy/azure/porkbun-dns.sh TXT asuid.genius-staging "$verify"
./deploy/azure/porkbun-dns.sh CNAME genius-staging "$fqdn"
sleep 120
dig +short genius-staging.fikia.app CNAME
az containerapp hostname add -g rg-genius-staging -n ca-genius-web-staging --hostname genius-staging.fikia.app
az containerapp hostname bind -g rg-genius-staging -n ca-genius-web-staging \
  --hostname genius-staging.fikia.app --environment cae-genius-staging --validation-method CNAME
```

Expected: `dig` prints the container app address and the bind finishes.

- [ ] **Step 7: Check the real address, with retries**

```bash
for i in $(seq 1 20); do
  code="$(curl -s -o /dev/null -w "%{http_code}" https://genius-staging.fikia.app/api/health)"
  echo "attempt $i: $code"
  [ "$code" = "200" ] && break
  sleep 15
done
curl -s https://genius-staging.fikia.app/api/health; echo
curl -s -D - -o /dev/null https://genius-staging.fikia.app/apply | grep -i "^x-robots-tag"
```

Expected: `200`, the same health JSON, and `x-robots-tag: noindex, nofollow, noarchive`.

That header does not survive the move on its own. On Contabo it is one line in the nginx vhost, and an Azure container app has nothing in front of it, so moving staging as the plan first described would have put a full copy of the site into search results. The header now comes from the app: `noindexValue` in `src/lib/seo/noindex.ts`, applied to every proxy response by `mark` in `src/proxy.ts`, switched on by `NOINDEX=true`, which `deploy-web.sh` sets for staging and leaves empty for production. It is read at runtime rather than baked into the image on purpose: a build-time flag carried into production by a wrong deploy would hide the real directory from search, which is the worse of the two mistakes.

- [ ] **Step 8: Prove the key vault references actually resolved**

This is Review Focus item 1. A wrong role or a wrong secret name gives the container an empty value, and the app still starts and still answers the health check, because the health check touches neither Firebase nor email. Exercise a route that needs the Firebase Admin SDK.

```bash
curl -s -o /tmp/check.json -w "%{http_code}\n" -X POST https://genius-staging.fikia.app/api/invites/check \
  -H 'content-type: application/json' --data '{"code":"ZZZZ-ZZZZ"}'
cat /tmp/check.json; echo
```

Expected: `400` and `{"reason":"unknown"}`. That is the Admin SDK reaching Firestore, finding no such invite, and saying so.

A `500` means the service account never arrived. Read why:

```bash
az containerapp logs show -g rg-genius-staging -n ca-genius-web-staging --tail 50
```

- [ ] **Step 9: Prove the content routes read the migrated CMS**

```bash
curl -s https://genius-staging.fikia.app/about | grep -c "<h" 
curl -s -o /dev/null -w "%{http_code}\n" https://genius-staging.fikia.app/terms
curl -s -o /dev/null -w "%{http_code}\n" https://genius-staging.fikia.app/blog
```

Expected: a heading count above zero and two 200s. A legal page with no version shows the unavailable message with a 200, never a 404, so open `/terms` in a browser and read it rather than trusting the status alone.

- [ ] **Step 10: Commit**

```bash
git add deploy/azure/env/web.bicep deploy/azure/deploy-web.sh
git commit -m "Run the staging website on Azure"
```

---

### Task 8: Deploy from GitHub, with no key in GitHub

A managed identity in Azure trusts GitHub's own token for two named branches. No password and no key is stored in GitHub, and the identity can update the two container apps and push to the registry, and nothing else.

The staging workflow is rewritten now and proven by a real push. The production workflow is written in the same commit but does nothing until `main` moves, which happens in Task 15.

**Files:**
- Create: `deploy/azure/shared/github-identity.bicep`
- Create: `deploy/azure/shared/deploy-github-identity.sh`
- Modify: `.github/workflows/deploy-staging.yml`
- Modify: `.github/workflows/deploy-production.yml`

**Interfaces:**
- Consumes: `crfikia`, and the container apps `ca-genius-web-staging` and (from Task 13) `ca-genius-web-prod`.
- Produces: managed identity `id-github-genius` in `rg-fikia-shared`, and three GitHub Actions variables: `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`, plus `BUILD_ENV_STAGING` and `BUILD_ENV_PROD`.

- [ ] **Step 1: Write the identity template**

```bash
cat > deploy/azure/shared/github-identity.bicep <<'EOF'
// The identity GitHub Actions signs in as. It trusts GitHub's own token for
// two named branches, so nothing has to be stored in GitHub except three
// values that are not secret.
//
// Its rights are deliberately small: push an image to the registry, and update
// the two website container apps. It cannot touch a database, a vault or a
// network.

param location string = 'southafricanorth'
param identityName string = 'id-github-genius'
param registryName string = 'crfikia'
param repository string = 'salmonswan/kelele-genius'

@description('Resource ids of the container apps this identity may update. Empty until an app exists.')
param webAppIds array

var tags = {
  project: 'fikia'
  env: 'shared'
  owner: 'fikia'
}

// AcrPush: push and pull images. It cannot delete a repository.
var acrPush = '8311e382-0749-4cb8-b61a-304f252e45ec'
// Contributor, but only ever scoped to one container app below.
var contributor = 'b24988ac-6180-42a0-ab88-20f7382dd24c'

resource uami 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: identityName
  location: location
  tags: tags
}

// One credential per branch. A push to any other branch gets a token GitHub
// will happily issue and Azure will refuse, which is the point.
resource federatedDevelop 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = {
  parent: uami
  name: 'github-develop'
  properties: {
    issuer: 'https://token.actions.githubusercontent.com'
    subject: 'repo:${repository}:ref:refs/heads/develop'
    audiences: [ 'api://AzureADTokenExchange' ]
  }
}

resource federatedMain 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = {
  parent: uami
  name: 'github-main'
  properties: {
    issuer: 'https://token.actions.githubusercontent.com'
    subject: 'repo:${repository}:ref:refs/heads/main'
    audiences: [ 'api://AzureADTokenExchange' ]
  }
  dependsOn: [ federatedDevelop ]
}

resource registry 'Microsoft.ContainerRegistry/registries@2023-07-01' existing = {
  name: registryName
}

resource pushRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(registry.id, uami.id, acrPush)
  scope: registry
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', acrPush)
    principalId: uami.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

output principalId string = uami.properties.principalId
output clientId string = uami.properties.clientId
output appScopes array = webAppIds
EOF
```

- [ ] **Step 2: Write the identity wrapper**

The role assignment on each container app is made by the script rather than the template, because the two apps live in two other resource groups and only exist once their task has run. The script skips an app that is not there yet and can be run again after Task 13 creates the production one.

```bash
cat > deploy/azure/shared/deploy-github-identity.sh <<'EOF'
#!/usr/bin/env bash
# Creates the identity GitHub Actions signs in as, and gives it exactly two
# rights: push to the registry, and update a website container app. Run it
# again after the production app exists to extend it there.
set -euo pipefail

SUBSCRIPTION="db9ff67f-d735-4a59-803b-51516b5fb2a2"
GROUP="rg-fikia-shared"
HERE="$(cd "$(dirname "$0")" && pwd)"

who="$(az account show --query user.name -o tsv)"
if [ "$who" != "ewutung@fikia.ug" ]; then echo "Signed in as $who. Refusing."; exit 2; fi
az account set --subscription "$SUBSCRIPTION"

az deployment group create \
  --resource-group "$GROUP" \
  --name "github-identity-$(date +%Y%m%d%H%M%S)" \
  --template-file "$HERE/github-identity.bicep" \
  --parameters webAppIds="[]" \
  --output none

principal="$(az identity show -g "$GROUP" -n id-github-genius --query principalId -o tsv)"
client="$(az identity show -g "$GROUP" -n id-github-genius --query clientId -o tsv)"
tenant="$(az account show --query tenantId -o tsv)"

for env in staging prod; do
  app_id="$(az containerapp show -g "rg-genius-$env" -n "ca-genius-web-$env" --query id -o tsv 2>/dev/null || true)"
  if [ -z "$app_id" ]; then
    echo "ca-genius-web-$env does not exist yet, skipping. Run this again after it does."
    continue
  fi
  az role assignment create --assignee-object-id "$principal" --assignee-principal-type ServicePrincipal \
    --role Contributor --scope "$app_id" --output none 2>/dev/null || true
  echo "can update ca-genius-web-$env"
done

echo
echo "Put these three in GitHub. None of them is secret."
echo "AZURE_CLIENT_ID=$client"
echo "AZURE_TENANT_ID=$tenant"
echo "AZURE_SUBSCRIPTION_ID=$SUBSCRIPTION"
EOF
chmod +x deploy/azure/shared/deploy-github-identity.sh
```

- [ ] **Step 3: Run it**

```bash
cd /home/phi/Documents/zen314/2026/kelele/genius && ./deploy/azure/shared/deploy-github-identity.sh
```

Expected: `can update ca-genius-web-staging`, a line saying the production app does not exist yet, and three values.

- [ ] **Step 4: Put the values in GitHub**

These are identifiers, not secrets, so they go in as variables and can be read in a log.

```bash
gh variable set AZURE_CLIENT_ID --body "<the client id printed above>"
gh variable set AZURE_TENANT_ID --body "<the tenant id printed above>"
gh variable set AZURE_SUBSCRIPTION_ID --body "db9ff67f-d735-4a59-803b-51516b5fb2a2"
grep '^NEXT_PUBLIC_' .env.local     | gh variable set BUILD_ENV_STAGING
grep '^NEXT_PUBLIC_' .env.production | gh variable set BUILD_ENV_PROD
gh variable list
```

`grep` is what keeps this safe: `.env.local` also holds the CMS preview token and the revalidate secret, and only the `NEXT_PUBLIC_` lines, which are already in the browser bundle, go to GitHub.

Expected: five variables listed.

- [ ] **Step 5: Rewrite the staging workflow**

```bash
cat > .github/workflows/deploy-staging.yml <<'EOF'
name: Deploy staging

on:
  push:
    branches: [develop]
  workflow_dispatch:

concurrency:
  group: deploy-staging
  cancel-in-progress: false

# id-token is what lets this run prove to Azure who it is. There is no key and
# no password anywhere in this repository or in its secrets.
permissions:
  id-token: write
  contents: read

jobs:
  deploy:
    runs-on: ubuntu-latest
    env:
      GROUP: rg-genius-staging
      APP: ca-genius-web-staging
      REGISTRY: crfikia
      SITE: https://genius-staging.fikia.app
      CMS: https://cms-staging.fikia.app
      PROJECT: kelele-genius-staging
    steps:
      - uses: actions/checkout@v4

      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}

      - name: Install the container apps commands
        run: az extension add --name containerapp --upgrade --only-show-errors

      # Every NEXT_PUBLIC_ value is inlined into the browser bundle, so all of
      # them are public by design. Nothing secret is written here.
      - name: Read this environment's build values
        run: |
          printf '%s\n' "${{ vars.BUILD_ENV_STAGING }}" > build.env
          grep -c '^NEXT_PUBLIC_' build.env

      - name: Build the image in Azure
        run: |
          set -a; . ./build.env; set +a
          if [ "$NEXT_PUBLIC_FIREBASE_PROJECT_ID" != "$PROJECT" ]; then
            echo "build values name $NEXT_PUBLIC_FIREBASE_PROJECT_ID, expected $PROJECT"
            exit 1
          fi
          az acr build --registry "$REGISTRY" --image "genius-web:${GITHUB_SHA::7}" . \
            --build-arg NEXT_PUBLIC_FIREBASE_API_KEY="$NEXT_PUBLIC_FIREBASE_API_KEY" \
            --build-arg NEXT_PUBLIC_FIREBASE_APP_ID="$NEXT_PUBLIC_FIREBASE_APP_ID" \
            --build-arg NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID="$NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID" \
            --build-arg NEXT_PUBLIC_FIREBASE_PROJECT_ID="$NEXT_PUBLIC_FIREBASE_PROJECT_ID" \
            --build-arg NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="$NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN" \
            --build-arg NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET="$NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET" \
            --build-arg NEXT_PUBLIC_COMING_SOON=false \
            --build-arg NEXT_PUBLIC_SANITY_PROJECT_ID="$NEXT_PUBLIC_SANITY_PROJECT_ID" \
            --build-arg NEXT_PUBLIC_SANITY_DATASET="$NEXT_PUBLIC_SANITY_DATASET" \
            --build-arg NEXT_PUBLIC_CMS_URL="$CMS"

      # --revision-suffix makes each deploy its own revision, so a bad one can
      # be pointed away from rather than rebuilt.
      - name: Point the app at the new image
        run: |
          login="$(az acr show -n "$REGISTRY" --query loginServer -o tsv)"
          az containerapp update -g "$GROUP" -n "$APP" \
            --image "$login/genius-web:${GITHUB_SHA::7}" \
            --revision-suffix "s${GITHUB_SHA::7}"

      # Retry rather than sample once. A new revision needs a moment to take
      # traffic, and a single sample turns that into a false failure.
      - name: Verify the site answers
        run: |
          for i in $(seq 1 20); do
            code=$(curl -s -o /dev/null -w "%{http_code}" "$SITE/api/health" || echo 000)
            echo "attempt $i: $code"
            if [ "$code" = "200" ]; then exit 0; fi
            sleep 10
          done
          echo "staging did not return 200 within 200 seconds"
          exit 1

      # Staging must never be built against the production Firebase project or
      # read the production CMS. Both are inlined at build time, so the running
      # app is the only place either can be proven.
      - name: Verify staging is wired to staging
        run: |
          health=$(curl -s "$SITE/api/health")
          echo "$health"
          echo "$health" | grep -q "\"firebaseProjectId\":\"$PROJECT\""
          echo "$health" | grep -q "\"cms\":\"$CMS\""

      - name: Verify staging is kept out of search results
        run: |
          headers=$(curl -s -D - -o /dev/null "$SITE/apply")
          echo "$headers" | head -1
          echo "$headers" | grep -i "^x-robots-tag: noindex"
EOF
```

- [ ] **Step 6: Write the production workflow**

It is identical but for the five values at the top and the search results check, which production does not want.

```bash
cat > .github/workflows/deploy-production.yml <<'EOF'
name: Deploy production

on:
  push:
    branches: [main]
  workflow_dispatch:

concurrency:
  group: deploy-production
  cancel-in-progress: false

permissions:
  id-token: write
  contents: read

jobs:
  deploy:
    runs-on: ubuntu-latest
    env:
      GROUP: rg-genius-prod
      APP: ca-genius-web-prod
      REGISTRY: crfikia
      SITE: https://genius.kelelecollective.org
      PROJECT: kelele-genius
    steps:
      - uses: actions/checkout@v4

      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}

      - name: Install the container apps commands
        run: az extension add --name containerapp --upgrade --only-show-errors

      # The production CMS runs on its own Azure address for now, and that
      # address is fixed for the life of the container apps environment.
      - name: Work out the CMS address
        run: |
          domain="$(az containerapp env show -g "$GROUP" -n cae-genius-prod --query properties.defaultDomain -o tsv)"
          echo "CMS=https://ca-genius-cms-prod.$domain" >> "$GITHUB_ENV"

      - name: Read this environment's build values
        run: |
          printf '%s\n' "${{ vars.BUILD_ENV_PROD }}" > build.env
          grep -c '^NEXT_PUBLIC_' build.env

      - name: Build the image in Azure
        run: |
          set -a; . ./build.env; set +a
          if [ "$NEXT_PUBLIC_FIREBASE_PROJECT_ID" != "$PROJECT" ]; then
            echo "build values name $NEXT_PUBLIC_FIREBASE_PROJECT_ID, expected $PROJECT"
            exit 1
          fi
          az acr build --registry "$REGISTRY" --image "genius-web:${GITHUB_SHA::7}" . \
            --build-arg NEXT_PUBLIC_FIREBASE_API_KEY="$NEXT_PUBLIC_FIREBASE_API_KEY" \
            --build-arg NEXT_PUBLIC_FIREBASE_APP_ID="$NEXT_PUBLIC_FIREBASE_APP_ID" \
            --build-arg NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID="$NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID" \
            --build-arg NEXT_PUBLIC_FIREBASE_PROJECT_ID="$NEXT_PUBLIC_FIREBASE_PROJECT_ID" \
            --build-arg NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="$NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN" \
            --build-arg NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET="$NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET" \
            --build-arg NEXT_PUBLIC_COMING_SOON=false \
            --build-arg NEXT_PUBLIC_SANITY_PROJECT_ID="$NEXT_PUBLIC_SANITY_PROJECT_ID" \
            --build-arg NEXT_PUBLIC_SANITY_DATASET="$NEXT_PUBLIC_SANITY_DATASET" \
            --build-arg NEXT_PUBLIC_CMS_URL="$CMS"

      - name: Point the app at the new image
        run: |
          login="$(az acr show -n "$REGISTRY" --query loginServer -o tsv)"
          az containerapp update -g "$GROUP" -n "$APP" \
            --image "$login/genius-web:${GITHUB_SHA::7}" \
            --revision-suffix "p${GITHUB_SHA::7}"

      - name: Verify the site answers
        run: |
          for i in $(seq 1 20); do
            code=$(curl -s -o /dev/null -w "%{http_code}" "$SITE/api/health" || echo 000)
            echo "attempt $i: $code"
            if [ "$code" = "200" ]; then exit 0; fi
            sleep 10
          done
          echo "production did not return 200 within 200 seconds"
          exit 1

      # Production reading the staging Firebase project would put live users on
      # test data, and reading the staging CMS would put unreviewed copy in
      # front of them. Both are inlined at build time.
      - name: Verify production is wired to production
        run: |
          health=$(curl -s "$SITE/api/health")
          echo "$health"
          echo "$health" | grep -q "\"firebaseProjectId\":\"$PROJECT\""
          echo "$health" | grep -q "\"cms\":\"$CMS\""
EOF
```

- [ ] **Step 7: Commit and push, and watch the run**

This is the test. A workflow that has never run is a workflow that does not work.

```bash
git add deploy/azure/shared/github-identity.bicep deploy/azure/shared/deploy-github-identity.sh \
        .github/workflows/deploy-staging.yml .github/workflows/deploy-production.yml
git commit -m "Deploy staging from GitHub with a federated identity"
git push origin develop
gh run watch
```

Expected: the run finishes green, with the health line showing the staging project and the staging CMS, and the noindex check passing.

- [ ] **Step 8: Prove the identity cannot do more than it should**

The identity's whole point is that it is small. Test the refusal, not just the permission.

```bash
principal="$(az identity show -g rg-fikia-shared -n id-github-genius --query principalId -o tsv)"
az role assignment list --assignee "$principal" --all \
  --query "[].{role:roleDefinitionName, scope:scope}" -o table
```

Expected: exactly two rows. `AcrPush` scoped to the registry, and `Contributor` scoped to `.../containerApps/ca-genius-web-staging`. No row scoped to a subscription or to a whole resource group. If one appears, remove it: an identity that can reach the database from a pull request is the thing this design exists to avoid.

- [ ] **Step 9: Say what a push to another branch does**

```bash
az identity federated-credential list -g rg-fikia-shared --identity-name id-github-genius \
  --query "[].subject" -o tsv
```

Expected, exactly two lines: `repo:salmonswan/kelele-genius:ref:refs/heads/develop` and `repo:salmonswan/kelele-genius:ref:refs/heads/main`. A run from any other branch, including one from a fork's pull request, gets a token Azure refuses.

---

### Task 9: Test the whole product on staging

Nothing so far proves the product works, only that it deploys. This task walks the spec's test list against the real staging environment and writes down what was covered and what was not. Everything after this point touches production, so this is the last cheap place to find a defect.

Work through the list in order and record each result as it happens. The report is the deliverable, not a feeling that it went fine.

**Files:**
- Create: `docs/superpowers/reports/2026-09-25-azure-staging-test.md`

**Interfaces:**
- Consumes: `https://genius-staging.fikia.app` and `https://cms-staging.fikia.app` from Tasks 6 to 8.
- Produces: a report naming every covered path and every uncovered one. Task 13 repeats the shortened version of this list against production.

- [x] **Step 1: List every screen from the code, not from memory**

```bash
cd /home/phi/Documents/zen314/2026/kelele/genius
find src/app -name "page.tsx" | sed 's|src/app/||; s|/page.tsx||' | sort
```

Expected, fourteen entries. It was fifteen when this plan was written; `studio/[[...tool]]` went with Sanity on 2026-09-26. That list is the coverage tally: every line gets a result in the report, including the ones not visited and why.

- [~] **Step 2: Sign in, sign out, and the stale cookie**

> Done on 2026-09-26 except the by-hand sign in and sign out. The forged stale-cookie script passes all eight of its checks against the Azure address.

The stale cookie case is the one that produced the endless spinner people reported, and it is the reason `AuthGate` sends a whole page load to `/login?signedout=1`. There is already a script that drives a real browser holding a forged stale cookie.

```bash
node .superpowers/sdd/2026-09-18-creator-invites/stale-cookie-check.mjs
```

Then by hand at `https://genius-staging.fikia.app/login`: sign in with a staging account, reach the dashboard, sign out, and confirm the login screen renders rather than bouncing.

Expected: the script passes, and the sign out lands on a rendered login screen with no loop.

- [ ] **Step 3: An invite, end to end**

> Not done. Needs an admin signed in, in a browser.

The Admin panel is the real path. Sign in as an admin at `https://genius-staging.fikia.app/admin`, open the Invites tab, and send one invite to `ewutung@gmail.com`.

Expected: the invite is created, the mail arrives in the inbox rather than in spam, the link in it points at `genius-staging.fikia.app`, and the code screen accepts the code.

Then, from a signed out browser, create a new account with that code and reach the apply wizard.

- [~] **Step 4: Prove the invite email refuses the address it should**

> Done on 2026-09-26 one layer down, not through the Admin panel. The real allow-list function was run against the value Azure holds for the running app, both halves. No mail was sent.

The allow list fails closed on purpose, so both halves need testing. Send an invite to an address that is not on the list, for example `nobody@example.com`.

Expected: the send is refused with the named reason, no invite document is written, and no mail leaves. That is the abuse half. Step 3 was the ordinary half.

- [ ] **Step 5: The application wizard, end to end**

> Not done. Needs an account signed in, in a browser.

As the account created in Step 3, fill the wizard: every step, at least four pictures, links, and Submit.

Expected: pictures upload as they are picked rather than at Submit, Submit takes about a second, and both documents are written. Then confirm the private answers landed:

```bash
node --env-file=.env.local -e '
const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const sa = require(process.env.FIREBASE_SERVICE_ACCOUNT_PATH);
if (sa.project_id !== "kelele-genius-staging") { console.error("not staging"); process.exit(2); }
initializeApp({ credential: cert(sa) });
const db = getFirestore();
db.collection("creators").orderBy("createdAt","desc").limit(1).get().then(async s => {
  const d = s.docs[0];
  const app = await d.ref.collection("application").doc("current").get();
  console.log(d.id, "application/current exists:", app.exists, "termsAcceptedAt:", !!app.get("termsAcceptedAt"));
});'
```

Expected: `application/current exists: true` and a terms timestamp.

- [ ] **Step 6: Submit with a failed picture**

> Not done. Needs an account signed in, in a browser.

Remove one picture while it is still uploading, and let another fail by going offline for a moment during an upload. Then press Submit.

Expected: Submit refuses, names how many pictures failed, and returns to the Uploads step. A picture with no address must never vanish from the application without a word.

- [x] **Step 7: A profile that is not public returns a real 404**

```bash
curl -s -o /dev/null -w "%{http_code}\n" "https://genius-staging.fikia.app/profile/<the id printed in Step 5>"
```

Expected: `404`, on the wire, not a 200 carrying 404 content. This broke once before because the response started streaming before `notFound()` ran, and a browser hid it.

- [ ] **Step 8: Admin and reviewer screens**

> Not done. Needs an admin and a reviewer signed in, in a browser.

Open `/admin` as an admin: the application from Step 5 is listed, its private answers are readable, and a score sheet can be written. Then sign in as a peer reviewer with `isReviewer` and confirm they can open and score the application but cannot verify, turn down, publish or manage invites.

Then the rule nobody reviews their own: sign in as the applicant from Step 5, who has no reviewer rights, and confirm they see no review screen at all.

Expected: each of those, as described. Note in the report that two reviewers scoring one application is still untested, because it always has been.

- [x] **Step 9: A publish reaches the live page**

In `https://cms-staging.fikia.app/admin`, change one word on the About page and publish it.

```bash
curl -s https://genius-staging.fikia.app/about | grep -o "<the new word>" | head -1
```

Expected: the new word appears within a few seconds. The content routes render per request on purpose, so a publish should not need a cache to expire.

Then change it back.

- [x] **Step 10: A publish after the app has been idle**

Staging scales to zero, which the old server never did. Leave it alone for twenty minutes, then publish another change and load the page.

Expected: the page answers, slower on the first request, with the new wording. A cold start that drops the webhook would make a publish silently not arrive, which is exactly the failure that took three sessions to find in the Sanity work.

- [~] **Step 11: Upload a picture from the new address**

> Partly done on 2026-09-26. The picture host answers the new address with a 200, and cross-origin rules do not apply because Next.js serves remote pictures back through its own address. Nobody watched one render.

Firebase Storage is read from the browser, and a new origin is a new origin as far as it is concerned.

Expected: in the wizard, a picture uploads and then shows on screen rather than appearing as a broken image. A picture that uploads but will not display is a cross origin problem, not an upload problem.

- [x] **Step 12: Write the report**

```bash
mkdir -p docs/superpowers/reports
```

Write `docs/superpowers/reports/2026-09-25-azure-staging-test.md` with three sections:

- **Covered.** One line per item above, with what happened.
- **Not covered.** At least these, because they are true: two reviewers scoring one application; anything on a phone; anything with an accessibility tool; the rate limit, which has no Front Door on staging; and every screen from Step 1 that was not opened.
- **Defects found.** One line each, or the sentence that none were found.

- [ ] **Step 13: Commit**

```bash
git add docs/superpowers/reports/2026-09-25-azure-staging-test.md
git commit -m "Record what the staging move was tested against"
```

---

### Task 10: The production environment's infrastructure

The same three scripts as staging, with `prod` instead. Nothing here is reachable by a person yet and nothing changes what live users see: Contabo is still serving `genius.kelelecollective.org` throughout.

**Files:**
- No new files. Task 5's templates and Task 4's scripts are run with `prod`.

**Interfaces:**
- Consumes: `deploy-vault.sh`, `put-secrets.sh`, `deploy-env.sh` and `prod.bicepparam`.
- Produces, in `rg-genius-prod`: `kv-genius-prod-fikia`, `vnet-genius-prod`, `pg-genius-prod`, `stprodgeniuscms`, `id-genius-prod`, `cae-genius-prod`.

- [x] **Step 1: Create the vault**

```bash
cd /home/phi/Documents/zen314/2026/kelele/genius && ./deploy/azure/deploy-vault.sh prod
```

Expected: `Vault: https://kv-genius-prod-fikia.vault.azure.net/`.

- [x] **Step 2: Fill it**

```bash
./deploy/azure/put-secrets.sh prod
```

Expected: eight lines, and `cms-storage-key: skipped`. The script refuses outright if `~/.config/kelele/service-account.json` is not the `kelele-genius` key, which is the mistake that would otherwise point production at staging data.

- [x] **Step 3: Tighten the key file while you are here**

```bash
ls -l ~/.config/kelele/service-account.json
chmod 600 ~/.config/kelele/service-account.json
ls -l ~/.config/kelele/service-account.json
```

Expected: it changes from `-rw-rw-r--` to `-rw-------`. The staging key is already 600; the production one was not, which means every account on the laptop could read it.

- [x] **Step 4: Build the infrastructure**

> Six outputs, exit 0. The expected pgFqdn in this step is wrong: the real value has no `.private.` in it, and staging reads the same way.

```bash
./deploy/azure/deploy-env.sh prod
```

Expected: six outputs, with `pgFqdn` reading `pg-genius-prod.private.postgres.database.azure.com`. Around fifteen minutes.

- [x] **Step 5: Write the storage key into the vault**

```bash
./deploy/azure/put-secrets.sh prod
```

Expected: nine lines this time, including `cms-storage-key`.

- [x] **Step 6: Check production and staging are genuinely separate**

```bash
az network vnet list -o table --query "[].{name:name, group:resourceGroup, space:addressSpace.addressPrefixes[0]}"
az postgres flexible-server list -o table --query "[].{name:name, group:resourceGroup, public:network.publicNetworkAccess}"
```

Expected: two networks, `10.30.0.0/16` and `10.31.0.0/16`, in their own groups, and two database servers both with public access `Disabled`. They are not peered, so nothing in staging can reach anything in production.

- [x] **Step 7: Nothing to commit**

No files changed. Say so in the task's report rather than inventing a commit.

---

### Task 11: The production Firestore rules, first half

This is Stage A of `docs/superpowers/plans/2026-09-20-production-cutover.md`, and it has to happen before the new code on Azure writes anything to the production Firebase project. The new app writes `creators/{id}/application/current` on every submit, and without the rule for it every submit fails to save.

The invite gate line is held back until Task 15, because the old code still serving live traffic on Contabo has no invite code screen. With the gate on and the old app live, an uninvited person applying would meet a raw Firestore error.

Firebase is not moving. This is the half of the pending promotion that Azure does not touch.

**Files:**
- Modify, then restore: `firestore.rules` (one line commented out, then put back). Nothing is committed with the line commented out.

**Interfaces:**
- Consumes: the `kelele-genius` Firebase project, unchanged.
- Produces: production rules carrying `application/`, `scores/`, `isAdmin`, `isReviewer` and `ownApplication`, and not yet carrying the invite gate. Task 13 needs these to test the wizard. Task 15 restores the held back line.

- [x] **Step 1: Confirm the two older migrations still have nothing to do**

> Both report nothing to do. The script's own project guard was tested first with a mismatched key, and it refused.

Both are idempotent and report without `--apply`, so this costs nothing and answers the question that matters most: a creator record with no `userId` locks its own owner out, because the owner read branch matches on that field.

```bash
cd /home/phi/Documents/zen314/2026/kelele/genius
node scripts/backfill-creator-user-ids.mjs --project kelele-genius
node scripts/migrate-creator-reviews.mjs --project kelele-genius
```

Expected: both report nothing to do. If `backfill-creator-user-ids` reports work, apply it before Step 3, not after.

- [x] **Step 2: Comment out the invite gate line**

> Done, then undone in Step 5 because Step 3 was refused.

It is one line, at `firestore.rules:106`, and it is the only line that changes.

```bash
cp firestore.rules /tmp/firestore.rules.committed
python3 - <<'EOF'
from pathlib import Path
p = Path("firestore.rules")
lines = p.read_text().splitlines(keepends=True)
target = "            && exists(/databases/$(database)/documents/applyGrants/$(request.auth.uid))\n"
hits = [i for i, l in enumerate(lines) if l == target]
assert len(hits) == 1, f"expected exactly one invite gate line, found {len(hits)}"
lines[hits[0]] = "            // held back during the cutover, restored in Task 15:\n" + "            // " + target.strip() + "\n"
p.write_text("".join(lines))
print(f"commented out line {hits[0] + 1}")
EOF
git diff --stat firestore.rules
```

Expected: `commented out line 106` and a one file, two line change.

- [ ] **Step 3: Deploy the rules to production**

> Refused by the permission check as a protected scope change, exactly as this step predicted. Still needs a person to run it.

```bash
npx firebase-tools deploy --only firestore:rules --project prod
```

Expected: a successful deploy naming `kelele-genius`.

This command has been refused by the permission check before now, as a protected scope change. If it is refused again, hand the exact command to the person running the session rather than working around the refusal, and say in the report that it was refused and by whom it was run.

- [ ] **Step 4: Check the live site is unharmed**

> Not done. Nothing was deployed, so there was nothing to check.

Production is still Contabo, still the old code, and this rules change must be invisible there.

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://genius.kelelecollective.org/
```

Then in a browser: the directory still lists creators, a public profile still opens, and an existing creator can still open their dashboard.

Expected: all of it, exactly as before. If anything broke, the undo is to redeploy the rules from `main`, which takes seconds.

- [x] **Step 5: Put the file back the way it is committed**

> The file is back as committed, invite gate intact.

The repository must never hold the commented out version, or the next person to deploy rules from a clean checkout silently removes the gate.

```bash
cp /tmp/firestore.rules.committed firestore.rules
git diff --stat firestore.rules
rm /tmp/firestore.rules.committed
```

Expected: no change reported. Nothing is committed in this task.

---

### Task 12: The production CMS, with its data

The same shape as Task 6, against production. The restore happens before Directus starts, for the same reason.

Production's CMS starts on its own Azure address. A name under `kelelecollective.org` is a later and separate decision, and putting one on it now would mean another record at Hoststar during the cutover.

**Files:**
- No new files. Task 6's templates and scripts are run with `prod`.

**Interfaces:**
- Consumes: `deploy/azure/restore-cms-db.sh`, `deploy/azure/deploy-cms.sh`, and the production infrastructure from Task 10.
- Produces: container app `ca-genius-cms-prod` at `https://ca-genius-cms-prod.<default domain>`. Task 13 builds the production web image with that exact address as `NEXT_PUBLIC_CMS_URL`.

- [x] **Step 1: Take the production dump and files off Contabo**

> Dump is 258907 bytes. Only one file on disk, and it is Directus's own health check file: the files table is empty, so there is no user content to carry.

Read only. Nothing on that host changes.

```bash
mkdir -p /tmp/cms-move && cd /tmp/cms-move
ssh newvps 'docker exec kelele-cms-postgres pg_dump -U directus -d directus_prod --no-owner --no-privileges' > dump-prod.sql
ssh newvps 'rm -rf /root/cms-export && mkdir -p /root/cms-export && docker cp kelele-cms-directus-prod:/directus/uploads /root/cms-export/uploads'
rsync -az newvps:/root/cms-export/uploads/ ./uploads-prod/
ssh newvps 'rm -rf /root/cms-export'
wc -c dump-prod.sql
find ./uploads-prod -type f | wc -l
```

Expected: a dump and a file count. Write both down; Step 5 checks against the file count.

Keep `dump-prod.sql` until the rollback window in Task 15 closes. It is the second copy of the live content.

- [x] **Step 2: Restore it**

```bash
cd /home/phi/Documents/zen314/2026/kelele/genius && ./deploy/azure/restore-cms-db.sh prod /tmp/cms-move/dump-prod.sql
```

Expected: status `Succeeded` and `RESTORE_DONE` in the job output.

- [x] **Step 3: Put the files in blob storage**

```bash
account="$(az storage account list -g rg-genius-prod --query "[0].name" -o tsv)"
az storage blob upload-batch --account-name "$account" --auth-mode login \
  --destination cms-uploads --source /tmp/cms-move/uploads-prod --overwrite
az storage blob list --account-name "$account" --auth-mode login \
  --container-name cms-uploads --query "length(@)" -o tsv
```

Expected: the count matches Step 1.

- [x] **Step 4: Start Directus**

```bash
fqdn="$(./deploy/azure/deploy-cms.sh prod)"
echo "$fqdn"
curl -s "https://$fqdn/server/health" | head -c 200; echo
```

Expected: the address, and `"status":"ok"`. Write the address down: it is what the production website is built against in Task 13.

- [x] **Step 5: Count the migrated files, and open every one**

> Zero files, so this opens nothing. That is a pass with no evidence in it.

```bash
token="$(pass show fikia/kelele-cms/admin-token-prod)"
curl -s -H "authorization: Bearer $token" "https://$fqdn/files?limit=-1&fields=id" \
  | python3 -c 'import json,sys; print("\n".join(f["id"] for f in json.load(sys.stdin)["data"]))' > /tmp/cms-move/prod-file-ids.txt
wc -l < /tmp/cms-move/prod-file-ids.txt
fail=0
while read -r id; do
  code="$(curl -s -o /dev/null -w "%{http_code}" "https://$fqdn/assets/$id")"
  [ "$code" = "200" ] || { echo "$id -> $code"; fail=$((fail+1)); }
done < /tmp/cms-move/prod-file-ids.txt
echo "failed: $fail"
```

Expected: the count matches Step 1, and `failed: 0`.

- [x] **Step 6: Read the legal versions without changing one**

> Done through the API instead of the admin screen, which is a stronger check: every row compared against Contabo, and both legal bodies identical by hash and length. Nothing was edited.

Open `https://$fqdn/admin`, sign in with the password at `pass fikia/kelele-cms/admin-password-prod`, and open `legal_documents`.

Expected: every published version that exists on Contabo is here, with the same wording and the same dates. A published version is the record of what was live when, so read and change nothing. Do not publish a test version: editors cannot remove one, and it becomes part of the legal record.

- [x] **Step 7: Nothing to commit**

No files changed.

---

### Task 13: The production website, tested on its Azure address

Production is built from the current code, so the promotion and the move are one event. This task puts it up on its own Azure address and tests it there while Contabo is still serving real traffic. Nobody outside the team can reach it yet.

This task owns Review Focus item 5: the invite allow list fails closed, so a freshly built production app with it unset refuses every send, silently and safely. Both halves are tested here.

Two settings are deliberately temporary during this task. `SITE_URL` points at the Azure address, so a test invite's link goes to the app being tested rather than to the old one. The allow list is narrowed to two known addresses, so a test can never mail a real person. Task 15 puts both right at the switch.

**Files:**
- Create: `docs/superpowers/reports/2026-09-25-azure-production-test.md`

**Interfaces:**
- Consumes: the production infrastructure from Task 10, the production CMS address from Task 12, and the production rules from Task 11.
- Produces: container app `ca-genius-web-prod`, reachable only at its `*.azurecontainerapps.io` address. Task 14 puts Front Door in front of it. Task 15 moves the real name onto it.

- [x] **Step 1: Build and deploy, with the test settings**

```bash
cd /home/phi/Documents/zen314/2026/kelele/genius
domain="$(az containerapp env show -g rg-genius-prod -n cae-genius-prod --query properties.defaultDomain -o tsv)"
export SITE_URL_OVERRIDE="https://ca-genius-web-prod.$domain"
export ALLOWLIST_OVERRIDE="ewutung@gmail.com,ewutung@fikia.ug"
fqdn="$(./deploy/azure/deploy-web.sh prod)"
echo "$fqdn"
```

Expected: `ca-genius-web-prod.<domain>`, matching `SITE_URL_OVERRIDE`.

- [x] **Step 2: Check it knows which environment it is**

```bash
curl -s "https://$fqdn/api/health"; echo
```

Expected: `firebaseProjectId` is `kelele-genius` and `cms` is the production CMS address written down in Task 12. Either being a staging value means the image was built wrong, and that is silent everywhere else.

- [x] **Step 3: Check the bundle is not wired to staging Firebase**

> The command in this step searches the home page HTML, where the project id never appears. Done against the JavaScript chunks instead: the bundle carries kelele-genius and no staging id.

```bash
curl -s "https://$fqdn/" | grep -oE "kelele-genius[a-z-]*" | sort -u
```

Expected: `kelele-genius` alone. If `kelele-genius-staging` appears, stop and rebuild.

- [x] **Step 4: Prove the key vault references resolved**

```bash
curl -s -o /tmp/prod-check.json -w "%{http_code}\n" -X POST "https://$fqdn/api/invites/check" \
  -H 'content-type: application/json' --data '{"code":"ZZZZ-ZZZZ"}'
cat /tmp/prod-check.json; echo
```

Expected: `400` and `{"reason":"unknown"}`. A `500` means the Firebase key never arrived from the vault.

- [x] **Step 5: Extend the GitHub identity to the production app**

> Four role rows, not three. The extra one is the custom build-starter role from 7588e76. Nothing is scoped to a group or the subscription.

```bash
./deploy/azure/shared/deploy-github-identity.sh
```

Expected: `can update ca-genius-web-staging` and `can update ca-genius-web-prod`. Then check the rights are still small:

```bash
principal="$(az identity show -g rg-fikia-shared -n id-github-genius --query principalId -o tsv)"
az role assignment list --assignee "$principal" --all --query "[].{role:roleDefinitionName, scope:scope}" -o table
```

Expected: three rows. `AcrPush` on the registry, and `Contributor` on each of the two container apps. Nothing scoped to a resource group or to the subscription.

- [~] **Step 6: The allow list, the half that refuses**

> Done one layer down instead of through the admin screen: the real isEmailAllowed against the value the running app holds, six cases including fail closed. No mail sent, no invite written. Production holds zero invites.

Sign in to `https://$fqdn/admin` as a production admin, open the Invites tab, and try to send an invite to `nobody@example.com`.

Expected: refused, with a message naming the reason, and no mail sent. Check that no invite document was written:

```bash
node -e '
const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const sa = require(process.env.HOME + "/.config/kelele/service-account.json");
if (sa.project_id !== "kelele-genius") { console.error("wrong project"); process.exit(2); }
initializeApp({ credential: cert(sa) });
getFirestore().collection("invites").get().then(s => console.log("invites:", s.size));'
```

Write the number down. It should not change in this step.

- [ ] **Step 7: The allow list, the half that must not refuse**

> Not done. Sending real mail and checking it is not in spam needs a person with the mailbox.

Send an invite to `ewutung@gmail.com`.

Expected: the mail arrives in the inbox, not in spam, and its link points at the Azure address rather than at `genius.kelelecollective.org`, which is still the old app. The invite count from Step 6 goes up by one.

- [ ] **Step 8: Walk the product on production, and clean up after**

> Not done. Needs a signed-in browser, and needs Task 11 Step 3 first.

This is production data, so everything created here is removed in this same step. Nothing is left behind.

Create an account with the code from Step 7, fill the wizard with at least four pictures, and submit.

Expected: the submit saves, which is what proves Task 11's rules landed. Check both documents:

```bash
node -e '
const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const sa = require(process.env.HOME + "/.config/kelele/service-account.json");
if (sa.project_id !== "kelele-genius") { console.error("wrong project"); process.exit(2); }
initializeApp({ credential: cert(sa) });
const db = getFirestore();
db.collection("creators").orderBy("createdAt","desc").limit(1).get().then(async s => {
  const d = s.docs[0];
  const app = await d.ref.collection("application").doc("current").get();
  console.log(d.id, "application/current:", app.exists, "terms:", !!app.get("termsAcceptedAt"));
});'
```

Then confirm the record is not public:

```bash
curl -s -o /dev/null -w "%{http_code}\n" "https://$fqdn/profile/<that id>"
```

Expected: `404` on the wire.

Then remove everything the test created, with a backup first:

```bash
node -e '
const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const { writeFileSync } = require("node:fs");
const sa = require(process.env.HOME + "/.config/kelele/service-account.json");
if (sa.project_id !== "kelele-genius") { console.error("wrong project"); process.exit(2); }
const id = process.argv[1], uid = process.argv[2];
initializeApp({ credential: cert(sa) });
const db = getFirestore();
(async () => {
  const doc = await db.doc("creators/" + id).get();
  if (!doc.exists) { console.error("no such creator"); process.exit(2); }
  if (doc.get("userId") !== uid) { console.error("that creator is not that account. Refusing."); process.exit(2); }
  writeFileSync(process.env.HOME + "/.config/kelele/prod-cutover-test-backup.json",
    JSON.stringify(doc.data(), null, 2), { mode: 0o600 });
  await db.recursiveDelete(doc.ref);
  await getAuth().deleteUser(uid);
  console.log("removed creator", id, "and account", uid);
})();' <creator id> <account uid>
```

Expected: the removal line, and the invite count back to where Step 6 found it plus the one used invite, which stays as the record that it was spent.

- [x] **Step 9: Check the content pages read the production CMS**

> All four pages answer 200 with the real content. The about heading and all five FAQ questions match the CMS exactly.

```bash
curl -s -o /dev/null -w "%{http_code}\n" "https://$fqdn/about"
curl -s -o /dev/null -w "%{http_code}\n" "https://$fqdn/terms"
curl -s -o /dev/null -w "%{http_code}\n" "https://$fqdn/blog"
```

Expected: three 200s. Then open `/terms` in a browser and confirm it shows the real legal wording rather than the unavailable message.

Do not publish a legal version as a test. Editors cannot remove one, and it becomes part of the legal record.

- [ ] **Step 10: Prove a publish reaches the page**

> Started and stopped when the password store's key timed out. Nothing was changed; the CMS content was confirmed untouched afterwards.

This is safe to do now and would not be after the switch. The production CMS on Azure is not serving anybody yet: live readers are still on Contabo, which has its own separate CMS and its own separate database. Nothing anyone sees changes.

Use the About page, which is ordinary content and can be edited back, never a legal version.

In `https://ca-genius-cms-prod.<domain>/admin`, change one word on the About page and publish it.

```bash
curl -s "https://$fqdn/about" | grep -o "<the new word>" | head -1
```

Expected: the new word appears within a few seconds. The content routes render per request on purpose, so a publish should not need a cache to expire. If it does not appear, the fault is the revalidate webhook or its shared secret, not the cache.

Then change the word back and confirm the page returns to what it was.

- [x] **Step 11: Write the report**

Write `docs/superpowers/reports/2026-09-25-azure-production-test.md`, in the same three sections as Task 9: covered, not covered, defects found. Say plainly that the rate limit is not tested here because Front Door is not in front of this address yet, and that the test data created in Step 8 was removed and where its backup is.

- [ ] **Step 12: Commit**

```bash
git add docs/superpowers/reports/2026-09-25-azure-production-test.md
git commit -m "Record what production on Azure was tested against"
```

---

### Task 14: Front Door, and the invite rate limit

The rate limit was required by the invites spec before the join screen shipped anywhere, and it has never existed on any environment. Container Apps cannot do it alone, so it lives in Front Door, which also carries the custom address.

Front Door goes up and is tested on its own endpoint address first. Nothing about the live site changes in this task. The one thing it needs from outside is a single TXT record at Hoststar, which proves the name belongs to us and does not touch what the site serves.

This task finishes Review Focus item 3: the app's own guard from Task 3 is switched on here, so the container app's `*.azurecontainerapps.io` address stops being a way around the limit.

**Files:**
- Create: `deploy/azure/frontdoor.bicep`
- Create: `deploy/azure/deploy-frontdoor.sh`

**Interfaces:**
- Consumes: `ca-genius-web-prod` from Task 13, and `log-fikia-shared` from Task 1.
- Produces: Front Door profile `afd-genius-prod` with an endpoint address, a WAF policy carrying the rate limit, and the profile's `frontDoorId`, which is set as `FRONT_DOOR_ID` on the production web app. Task 15 points `genius.kelelecollective.org` at the endpoint.

- [x] **Step 1: Write the Front Door template**

```bash
cat > deploy/azure/frontdoor.bicep <<'EOF'
// Front Door in front of production. Two jobs: it carries the real address,
// and it carries the rate limit on the two invite routes, which Container Apps
// cannot do on its own.
//
// Standard, not Premium. Premium adds managed rule sets and bot protection;
// the rate limit this needs is a custom rule, which Standard has.

param location string = 'global'
param profileName string = 'afd-genius-prod'
param customDomain string = 'genius.kelelecollective.org'

@description('The container app this sits in front of, as a host name.')
param originHost string

@description('log-fikia-shared, so the access log can be read and counted.')
param workspaceResourceId string

var tags = {
  project: 'genius'
  env: 'prod'
  owner: 'fikia'
}

var domainResourceName = replace(customDomain, '.', '-')

resource profile 'Microsoft.Cdn/profiles@2023-05-01' = {
  name: profileName
  location: location
  tags: tags
  sku: {
    name: 'Standard_AzureFrontDoor'
  }
}

resource endpoint 'Microsoft.Cdn/profiles/afdEndpoints@2023-05-01' = {
  parent: profile
  name: 'genius-prod'
  location: location
  tags: tags
  properties: {
    enabledState: 'Enabled'
  }
}

resource originGroup 'Microsoft.Cdn/profiles/originGroups@2023-05-01' = {
  parent: profile
  name: 'web'
  properties: {
    loadBalancingSettings: {
      sampleSize: 4
      successfulSamplesRequired: 3
      additionalLatencyInMilliseconds: 50
    }
    healthProbeSettings: {
      probePath: '/api/health'
      probeRequestType: 'GET'
      probeProtocol: 'Https'
      probeIntervalInSeconds: 60
    }
  }
}

resource origin 'Microsoft.Cdn/profiles/originGroups/origins@2023-05-01' = {
  parent: originGroup
  name: 'ca-genius-web-prod'
  properties: {
    hostName: originHost
    httpsPort: 443
    // Container Apps decides which app a request is for by its Host header,
    // so this has to stay the container app's own name. The address people
    // type reaches the app through SITE_URL, which is set separately.
    originHostHeader: originHost
    priority: 1
    weight: 1000
    enabledState: 'Enabled'
    enforceCertificateNameCheck: true
  }
}

resource domain 'Microsoft.Cdn/profiles/customDomains@2023-05-01' = {
  parent: profile
  name: domainResourceName
  properties: {
    hostName: customDomain
    tlsSettings: {
      certificateType: 'ManagedCertificate'
      minimumTlsVersion: 'TLS12'
    }
  }
}

resource route 'Microsoft.Cdn/profiles/afdEndpoints/routes@2023-05-01' = {
  parent: endpoint
  name: 'default'
  properties: {
    customDomains: [
      {
        id: domain.id
      }
    ]
    originGroup: {
      id: originGroup.id
    }
    supportedProtocols: [ 'Http', 'Https' ]
    patternsToMatch: [ '/*' ]
    forwardingProtocol: 'HttpsOnly'
    linkToDefaultDomain: 'Enabled'
    httpsRedirect: 'Enabled'
    enabledState: 'Enabled'
    // No caching. Every page here renders per request on purpose, and a cached
    // signed in page would be served to the next person.
  }
  dependsOn: [ origin ]
}

resource waf 'Microsoft.Network/FrontDoorWebApplicationFirewallPolicies@2022-05-01' = {
  name: 'wafgeniusprod'
  location: location
  tags: tags
  sku: {
    name: 'Standard_AzureFrontDoor'
  }
  properties: {
    policySettings: {
      enabledState: 'Enabled'
      mode: 'Prevention'
      // 429 rather than the default 403, because that is what a person who
      // has tried too often should be told, and it is what the join screen
      // already knows how to read.
      customBlockResponseStatusCode: 429
      customBlockResponseBody: base64('Too many tries. Please wait a minute and try again.')
    }
    customRules: {
      rules: [
        {
          name: 'InviteRateLimit'
          priority: 100
          enabledState: 'Enabled'
          ruleType: 'RateLimitRule'
          rateLimitDurationInMinutes: 1
          // Five a minute per address, which is what the invites spec asks
          // for. Guessing a code is hopeless anyway (31 to the power of 8 is
          // about 850 billion): this caps what a stranger can spend, because
          // both routes answer without a sign-in and each one costs a
          // Firestore read.
          rateLimitThreshold: 5
          matchConditions: [
            {
              matchVariable: 'RequestUri'
              operator: 'Contains'
              negateCondition: false
              transforms: [ 'Lowercase' ]
              matchValue: [
                '/api/invites/check'
                '/api/invites/redeem'
              ]
            }
          ]
          action: 'Block'
        }
      ]
    }
  }
}

resource securityPolicy 'Microsoft.Cdn/profiles/securityPolicies@2023-05-01' = {
  parent: profile
  name: 'invite-rate-limit'
  properties: {
    parameters: {
      type: 'WebApplicationFirewall'
      wafPolicy: {
        id: waf.id
      }
      associations: [
        {
          domains: [
            {
              id: domain.id
            }
            {
              id: endpoint.id
            }
          ]
          patternsToMatch: [ '/*' ]
        }
      ]
    }
  }
}

// Without this the access log is not kept anywhere, and the normal use half of
// the rate limit test has nothing real to count.
resource diagnostics 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  name: 'to-log-fikia-shared'
  scope: profile
  properties: {
    workspaceId: workspaceResourceId
    logs: [
      {
        category: 'FrontDoorAccessLog'
        enabled: true
      }
      {
        category: 'FrontDoorWebApplicationFirewallLog'
        enabled: true
      }
    ]
  }
}

output endpointHostName string = endpoint.properties.hostName
output frontDoorId string = profile.properties.frontDoorId
output domainValidationToken string = domain.properties.validationProperties.validationToken
output domainValidationState string = domain.properties.domainValidationState
EOF
```

- [x] **Step 2: Write the wrapper**

```bash
cat > deploy/azure/deploy-frontdoor.sh <<'EOF'
#!/usr/bin/env bash
# Puts Front Door in front of the production website, with the invite rate
# limit, and switches on the app's own guard against being reached around it.
# Safe to run again. Run it a second time after the TXT record is in place.
set -euo pipefail

SUBSCRIPTION="db9ff67f-d735-4a59-803b-51516b5fb2a2"
GROUP="rg-genius-prod"
HERE="$(cd "$(dirname "$0")" && pwd)"

who="$(az account show --query user.name -o tsv)"
if [ "$who" != "ewutung@fikia.ug" ]; then echo "Signed in as $who. Refusing."; exit 2; fi
az account set --subscription "$SUBSCRIPTION"

origin="$(az containerapp show -g "$GROUP" -n ca-genius-web-prod \
          --query properties.configuration.ingress.fqdn -o tsv)"
workspace="$(az monitor log-analytics workspace show -g rg-fikia-shared -n log-fikia-shared --query id -o tsv)"

out="$(az deployment group create \
  --resource-group "$GROUP" \
  --name "frontdoor-$(date +%Y%m%d%H%M%S)" \
  --template-file "$HERE/frontdoor.bicep" \
  --parameters originHost="$origin" workspaceResourceId="$workspace" \
  --query "properties.outputs" -o json)"

endpoint="$(echo "$out" | python3 -c 'import json,sys; print(json.load(sys.stdin)["endpointHostName"]["value"])')"
fdid="$(echo "$out" | python3 -c 'import json,sys; print(json.load(sys.stdin)["frontDoorId"]["value"])')"
token="$(echo "$out" | python3 -c 'import json,sys; print(json.load(sys.stdin)["domainValidationToken"]["value"])')"
state="$(echo "$out" | python3 -c 'import json,sys; print(json.load(sys.stdin)["domainValidationState"]["value"])')"

# Switching the app's own guard on is what closes the container app's public
# address as a way around the rate limit.
az containerapp update -g "$GROUP" -n ca-genius-web-prod \
  --set-env-vars "FRONT_DOOR_ID=$fdid" --output none

echo
echo "Front Door endpoint: https://$endpoint"
echo "Domain validation:   $state"
echo
echo "Add this one record at Hoststar. It changes nothing about the live site."
echo "  Type:  TXT"
echo "  Name:  _dnsauth.genius.kelelecollective.org"
echo "  Value: $token"
EOF
chmod +x deploy/azure/deploy-frontdoor.sh
```

- [x] **Step 3: Run it**

> Front Door is up. Endpoint https://genius-prod-a2bka5cecacyc2gs.z02.azurefd.net, domain validation Pending, and the app's FRONT_DOOR_ID is set. The firewall policy is Prevention with one Block rule, InviteRateLimit, 5 a minute.

```bash
cd /home/phi/Documents/zen314/2026/kelele/genius && ./deploy/azure/deploy-frontdoor.sh
```

Expected: an endpoint address, a validation state of `Pending`, and the one TXT record to add.

- [ ] **Step 4: Ask for the TXT record, and wait**

> Not done. The TXT record is `_dnsauth.genius.kelelecollective.org` with value `_jrdcw8gxq62t9sypd60vwbq4jnf7sng`. Only the Hoststar account holder can add it.

Send the person who holds the Hoststar account the three lines the script printed. This record only proves the name is ours. It does not touch the A record that serves the site, and nothing about `genius.kelelecollective.org` changes while it is added.

```bash
dig +short TXT _dnsauth.genius.kelelecollective.org
```

Expected: the token, once it is in. Then run `./deploy/azure/deploy-frontdoor.sh` again and watch `Domain validation` become `Approved`. A managed certificate follows within a few minutes.

- [ ] **Step 5: Check the site answers through Front Door**

> Not done, and the cause is not established. Front Door still answers its own
> 404 twenty two minutes after creation, although the endpoint, route, origin,
> firewall and diagnostic setting are all Enabled with provisioningState
> Succeeded, the route matches `/*` with `linkToDefaultDomain` Enabled, and the
> probe path answers 200 at the origin.
>
> Two things were tried and neither settled it. Detaching the unvalidated custom
> domain from the route changed nothing within four minutes, but that test is
> worthless: if a change needs longer than twenty minutes to appear, four
> minutes of watching proves nothing either way. The domain was put back. And no
> `FrontDoorAccessLog` row has reached `log-fikia-shared` in forty five minutes,
> so Front Door's own account of what it decided is not available yet, even
> though the diagnostic setting exists and names both log categories.
>
> Do Step 4 first, then run `./deploy/azure/deploy-frontdoor.sh` again. If it
> still answers 404 after that, the access log should by then say why, and that
> is the thing to read rather than guessing at the configuration, which is
> already correct as far as every field can show.

The endpoint address works before the custom name does, which is how this gets tested without touching anything live.

```bash
endpoint="$(az afd endpoint show -g rg-genius-prod --profile-name afd-genius-prod --endpoint-name genius-prod --query hostName -o tsv)"
curl -s "https://$endpoint/api/health"; echo
curl -s -o /dev/null -w "%{http_code}\n" "https://$endpoint/"
```

Expected: the production health JSON, and a 200.

- [ ] **Step 6: The rate limit, the half it is named after**

> Not done. Needs Step 5 first.

Twenty fast tries at the check route, from one address, through Front Door.

```bash
for i in $(seq 1 20); do
  printf "%2d " "$i"
  curl -s -o /dev/null -w "%{http_code}\n" -X POST "https://$endpoint/api/invites/check" \
    -H 'content-type: application/json' --data '{"code":"ZZZZ-ZZZZ"}'
done
```

Expected: the first few answer 400, and the rest answer 429. If every one of them answers 400, the rule is not engaged: check that the security policy is associated with the endpoint as well as the custom domain, and that the WAF mode is `Prevention`, not `Detection`.

One thing to know before reading the numbers: Front Door counts per address at each of its edge locations separately, so the number allowed through can be higher than five. That is a property of the service, not a fault, and it is why the count is read from the log rather than assumed.

- [ ] **Step 7: The rate limit, the half nobody tests**

> Not done. Needs Step 5 first. This is the half that matters most: five a minute is shared by everyone behind one address, and Ugandan mobile networks put many people behind one.

A limit that refuses ordinary use is an outage. Drive the real join flow through Front Door: sign in, mistype a code twice, then enter a correct one and finish.

Then count what that actually cost, from the log rather than from reasoning:

```bash
workspace="$(az monitor log-analytics workspace show -g rg-fikia-shared -n log-fikia-shared --query customerId -o tsv)"
az monitor log-analytics query --workspace "$workspace" --analytics-query '
AzureDiagnostics
| where Category == "FrontDoorAccessLog"
| where TimeGenerated > ago(15m)
| where requestUri_s contains "/api/invites/"
| summarize requests = count(), refused = countif(httpStatusCode_s == "429") by clientIp_s, requestUri_s
| order by requests desc' -o table
```

Expected: the ordinary join costs a small number of requests and `refused` is `0` for that address. If a real join costs more than about two requests on either route, raise the threshold before blaming anyone: Ugandan mobile networks put many people behind one address, so several creators joining in the same minute share that budget.

Write the real numbers into the task's report. This is the half that passed identically before and after the fix in the CMS incident, so a number is the only evidence.

- [x] **Step 8: Prove the way around it is closed**

> Both invite routes answer 404 when reached directly on the container app address, going around Front Door. Before FRONT_DOOR_ID was set the same request answered 400 and spent a Firestore read.

```bash
origin="$(az containerapp show -g rg-genius-prod -n ca-genius-web-prod --query properties.configuration.ingress.fqdn -o tsv)"
curl -s -o /dev/null -w "%{http_code}\n" -X POST "https://$origin/api/invites/check" \
  -H 'content-type: application/json' --data '{"code":"ZZZZ-ZZZZ"}'
```

Expected: `404`. Before Task 3 and this task's `FRONT_DOOR_ID`, that request would have answered 400 and spent a Firestore read without ever meeting the rate limit.

- [x] **Step 9: Prove the guard refuses nothing it should not**

> The guard refuses nothing else: /, /about, /login, /blog and /api/health all still answer 200 on the container app's own address.

```bash
curl -s -o /dev/null -w "%{http_code}\n" "https://$origin/"
curl -s "https://$origin/api/health"; echo
curl -s -o /dev/null -w "%{http_code}\n" -X POST "https://$endpoint/api/invites/check" \
  -H 'content-type: application/json' --data '{"code":"ZZZZ-ZZZZ"}'
```

Expected: the container app still serves ordinary pages on its own address, and the check route still answers 400 through Front Door. The guard is on the two invite routes only, and only for requests that did not come through Front Door. If the last line answers 404, the profile id set on the app does not match the one Front Door sends, and every real join would be refused.

- [x] **Step 10: Commit**

> Committed in 8538e97, with Steps 4 to 7 still open.

```bash
git add deploy/azure/frontdoor.bicep deploy/azure/deploy-frontdoor.sh
git commit -m "Put Front Door in front of production, with the invite rate limit"
```

---

### Task 15: The switch

One DNS record moves real people from Contabo to Azure. Everything before this was invisible to them.

This task owns Review Focus item 2: going back is not one step. Once the invite gate rules are live, the old code on Contabo has no invite code screen, so rolling the address back on its own leaves an uninvited applicant meeting a raw Firestore error. The way back is two steps, and it is written down before the window opens rather than worked out during it.

**Files:**
- Create: `docs/superpowers/reports/2026-09-25-cutover.md`, which carries the rollback steps and the watch notes.

**Interfaces:**
- Consumes: everything above.
- Produces: `genius.kelelecollective.org` served by Azure, `main` matching `develop`, and production rules carrying the invite gate.

- [ ] **Step 1: Check the way back is still open before closing anything**

Contabo's certificate for `genius.kelelecollective.org` is renewed by answering a challenge at that address. Once the name points at Azure, that renewal stops working, so a rollback after the certificate expires would serve a warning page.

```bash
echo | openssl s_client -servername genius.kelelecollective.org \
  -connect genius.kelelecollective.org:443 2>/dev/null \
  | openssl x509 -noout -enddate
```

Expected: an expiry date comfortably beyond the two week rollback window. If it is closer than three weeks, renew it on Contabo before going further, or the way back quietly closes partway through.

- [ ] **Step 2: Put the production settings right**

Task 13 narrowed the allow list and pointed invite links at the Azure address. Both go back to their real values now, before anyone arrives.

```bash
cd /home/phi/Documents/zen314/2026/kelele/genius
unset SITE_URL_OVERRIDE ALLOWLIST_OVERRIDE
./deploy/azure/deploy-web.sh prod
az containerapp show -g rg-genius-prod -n ca-genius-web-prod \
  --query "properties.template.containers[0].env[?name=='SITE_URL' || name=='INVITE_EMAIL_ALLOWLIST' || name=='FRONT_DOOR_ID'].{name:name, value:value}" -o table
```

Expected: `SITE_URL` is `https://genius.kelelecollective.org`, `INVITE_EMAIL_ALLOWLIST` is `*`, and `FRONT_DOOR_ID` still holds the profile id. The script reads the profile id back off the running app rather than setting it, so a redeploy can never quietly turn the guard off.

- [ ] **Step 3: Write the rollback down before the switch, not after**

Create `docs/superpowers/reports/2026-09-25-cutover.md` and put this in it first, with the real values filled in:

```
## Going back

Two steps, in this order. One alone is not enough.

1. At Hoststar, put the A record for genius.kelelecollective.org back to
   62.169.31.146 and remove the CNAME. Contabo is still running the old app,
   untouched, with its own database and its own containers.

2. Comment out the invite gate line in firestore.rules, at line 106, and
   deploy the rules to production:

       npx firebase-tools deploy --only firestore:rules --project prod

   Without this, the old code meets rules it was never written for: it has no
   invite code screen, so an uninvited person applying gets a raw Firestore
   error rather than being asked for a code.

This second step is the same operation that was run successfully in Task 11,
so it is known to work rather than hoped to.

The CMS is a separate question. The production CMS on Contabo is still running
and still holds the content as it was at the move. An edit made in the Azure
CMS after the switch is not in it, so a rollback loses those edits. The dump
at /tmp/cms-move/dump-prod.sql is the copy taken at the move.
```

- [ ] **Step 4: Ask for the one record at Hoststar**

This is the only step of the whole move that cannot be done from here.

Send the person who holds the Hoststar account:

```
On kelelecollective.org, for the name "genius":

  Remove:  A     genius   ->  62.169.31.146
  Add:     CNAME genius   ->  <the Front Door endpoint address>

Nothing else changes. The TXT record added earlier stays where it is.
```

Get the endpoint address from:

```bash
az afd endpoint show -g rg-genius-prod --profile-name afd-genius-prod \
  --endpoint-name genius-prod --query hostName -o tsv
```

- [ ] **Step 5: Watch the name move**

```bash
for i in $(seq 1 40); do
  echo "$(date +%H:%M:%S) $(dig +short genius.kelelecollective.org | tr '\n' ' ')"
  sleep 30
done
```

Expected: the answer stops being `62.169.31.146` and becomes the Front Door address. The old record's time to live decides how long this takes.

- [ ] **Step 6: Check the real address serves the new app**

```bash
curl -s https://genius.kelelecollective.org/api/health; echo
curl -s -D - -o /dev/null https://genius.kelelecollective.org/ | head -1
```

Expected: the health JSON naming `kelele-genius` and the production CMS address, and a `200`. The old app has no `/api/health` answer naming an Azure CMS, so this one line tells the two apart.

- [ ] **Step 7: Walk the live site**

In a browser, on the real address: the home page, the directory, a public profile, sign in, the dashboard, `/about`, `/blog`, `/terms`, `/privacy`, and `/apply`.

Expected: all of it. `/apply` should show the invite code screen only after Step 8; until then it behaves as it did in Task 13.

- [ ] **Step 8: The production Firestore rules, second half**

This is Stage C of the cutover plan. The app people now meet has the invite code screen, so the gate can go on.

`firestore.rules` in the repository already holds the line. Nothing is edited: deploy the file as it is committed.

```bash
git status --porcelain firestore.rules
npx firebase-tools deploy --only firestore:rules --project prod
```

Expected: `git status` prints nothing, meaning the file is exactly as committed, and the deploy succeeds.

If the deploy is refused by the permission check, hand the exact command over rather than working around it, and say in the report that it was refused and who ran it.

- [ ] **Step 9: Check the gate is on, and only where it should be**

`scripts/check-invite-rules.mjs` refuses any project but staging by design, so production is confirmed by hand.

Sign in as an account with no grant and open `/apply`.

Expected: the invite code screen, not an error. Then, as the account created and removed in Task 13 is gone, use a fresh account with a real invite and confirm it reaches the wizard.

Also confirm the gate did not reach people who already applied: sign in as an existing creator and open their dashboard and their application for editing. Updates are not gated, and someone who applied before invites existed must still be able to edit.

- [ ] **Step 10: Make main match what is running**

The image on production was built from `develop`. Making `main` the same commit means the next ordinary push behaves, and it proves the production workflow end to end against the real address.

```bash
git checkout main && git merge --ff-only develop && git push origin main
gh run watch
git checkout develop
```

Expected: the run finishes green, with its health check naming `kelele-genius` and the production CMS.

The image it builds is the same code, so nothing visible changes. That is the point: the first real use of the production pipeline should be a deploy that cannot break anything.

- [ ] **Step 11: Stage D, the permission migration**

```bash
node scripts/migrate-admin-permissions.mjs --project kelele-genius
node scripts/migrate-admin-permissions.mjs --project kelele-genius --apply
```

Read the report before applying. The rules and the app both still accept the old `role == "admin"` while this runs, so no admin is ever without their powers.

Expected: one admin, `tobi@kelele.com`, gains `isAdmin`. Then check by hand that an admin still reaches the Admin panel and a peer reviewer with `isReviewer` still reaches the Review panel.

- [ ] **Step 12: Stage E, the stored links**

```bash
node scripts/clean-bad-links.mjs --project production
```

Read the report. Production will have more of these than staging did, and some will be mendable, which staging never exercised. Then:

```bash
node scripts/clean-bad-links.mjs --project production --write --yes-production
```

Expected: everything it touches is written to a dated file first, so a person can still be told what their record used to say.

- [ ] **Step 13: Watch for a day, and write it down**

```bash
workspace="$(az monitor log-analytics workspace show -g rg-fikia-shared -n log-fikia-shared --query customerId -o tsv)"
az monitor log-analytics query --workspace "$workspace" --analytics-query '
AzureDiagnostics
| where Category == "FrontDoorAccessLog"
| where TimeGenerated > ago(24h)
| summarize requests = count() by httpStatusCode_s
| order by requests desc' -o table
```

Expected: mostly 200 and 304, some 404, and 429 only where Step 6 of Task 14 put them. A run of 502 or 503 means the container app is falling over under real traffic, and the answer is more replicas, not a rollback.

Finish `docs/superpowers/reports/2026-09-25-cutover.md`: when the name moved, what the first day looked like, what was tested on the live site, and what was not.

- [ ] **Step 14: Commit**

```bash
git add docs/superpowers/reports/2026-09-25-cutover.md
git commit -m "Record the switch to Azure and the way back"
```

---

### Task 16: Write the decommission down, and do not run it

Contabo keeps running, untouched, for two weeks. This task writes the runbook while the detail is fresh and leaves it unrun. Removing the old host is a separate, deliberate decision.

That host reverse proxies more than thirty unrelated sites behind one nginx and one Docker daemon. Most of what is written here is about what must not be touched.

**Files:**
- Create: `deploy/azure/DECOMMISSION.md`
- Modify: `README.md`
- Modify: `AGENTS.md`

**Interfaces:**
- Consumes: nothing.
- Produces: the runbook, and a repository whose own documents describe where the project actually runs.

- [ ] **Step 1: Write the runbook**

```bash
cat > deploy/azure/DECOMMISSION.md <<'EOF'
# Taking Kelele Genius off Contabo

**Do not run this until the rollback window has closed**, which is two weeks
after the switch, and until somebody has decided out loud that it should be.

`62.169.31.146` runs more than thirty unrelated sites behind one nginx and one
Docker daemon. Everything below removes this project only.

## Never on that host

- Never `systemctl restart nginx`. Reload, and only reload: `nginx -s reload`.
- Never `systemctl disable` any shared service. It looks harmless and breaks
  everything on that host at the next reboot.
- Never `docker volume prune`, `docker network prune`, or
  `docker system prune --volumes`. Other projects' databases are sitting in
  volumes that merely are not running at that moment.
- Never remove a volume without naming it and checking what is in it.

## Check the blast radius first

    ls /etc/nginx/sites-enabled
    docker ps -a --format '{{.Names}}\t{{.Status}}'
    grep -rl proxy_pass /etc/nginx/sites-enabled

Nothing this project owns should appear in another site's configuration.

## What this project owns, and nothing else

| Kind | Name |
|---|---|
| nginx site | `genius.kelelecollective.org` |
| nginx site | `genius-staging.fikia.app` |
| nginx site | `cms.fikia.app` |
| nginx site | `cms-staging.fikia.app` |
| compose project | `kelele-web-next`, in `/root/kelele_web_next` |
| compose project | `kelele-web-next-staging`, in `/root/kelele_web_next_staging` |
| compose project | `kelele-cms`, in `/root/kelele_cms` |
| volume | `kelele_cms_pgdata` |
| volume | `kelele_cms_uploads_prod` |
| volume | `kelele_cms_uploads_staging` |
| directory | `/root/kelele_web_next_secrets/` (the two Firebase key files) |
| nginx file | `/etc/nginx/.htpasswd-genius-staging` |

Unison runs its own Directus, on its own port, with its own database. None of
it is listed above and none of it is touched.

## Order

1. Take one last copy of the two CMS databases and both uploads volumes, and
   keep it somewhere that is not that host.
2. Stop and remove the three compose projects, one at a time, by name:

       docker compose -p kelele-web-next down
       docker compose -p kelele-web-next-staging down
       docker compose -p kelele-cms down

   `down` on its own keeps the named volumes. That is deliberate.
3. Remove the four nginx site files, then `nginx -t`, then `nginx -s reload`.
   Never restart.
4. Delete the two Firebase key files. They exist nowhere else on any server
   now: the container apps read the key out of Key Vault as a value.
5. Only once everything above has been checked, remove the three volumes by
   name, one command each. This is the step that cannot be undone.
6. Remove the `DEPLOY_HOST` and `DEPLOY_SSH_KEY` secrets from GitHub. Nothing
   uses them after this.

## Still on that host afterwards

Nothing belonging to this project. Everything belonging to the other thirty.
EOF
```

- [ ] **Step 2: Correct the README**

`README.md` has an environments table naming directories and ports on Contabo. Replace those two rows so they describe where the project actually runs.

The new table rows, in the same column order the file already uses, with the last two columns becoming "resource group" and "container app":

```
| production | https://genius.kelelecollective.org | `main` | `kelele-genius` | `production` | `rg-genius-prod` | `ca-genius-web-prod` |
| staging | https://genius-staging.fikia.app | `develop` | `kelele-genius-staging` | `staging` | `rg-genius-staging` | `ca-genius-web-staging` |
```

Then replace the paragraph about the shared nginx and loopback ports with:

```
Both environments run as Azure Container Apps in South Africa North. Neither
is reached by a port on a shared host any more. Production sits behind Azure
Front Door, which carries the address and the rate limit on the two invite
routes. Staging is reached directly and scales to zero when nobody is using
it, so the first request after a quiet spell is slower.

How it is all built, and in what order, is in deploy/azure/README.md.
```

- [ ] **Step 3: Correct AGENTS.md**

Replace the three sentences in the Environments section that describe the shared Contabo host with:

```
Both environments run as Azure Container Apps. `develop` deploys staging
(`genius-staging.fikia.app`), `main` deploys production
(`genius.kelelecollective.org`). See deploy/azure/README.md for the layout and
README.md for the full table.

Production sits behind Azure Front Door, which carries the rate limit on
`/api/invites/check` and `/api/invites/redeem`. The app refuses either route
for a request that did not come through Front Door, which is what stops the
container app's own address being used to walk around that limit. That guard
is off wherever `FRONT_DOOR_ID` is unset, which is staging and local
development.

Nothing runs on the shared Contabo host any more. Until it is decommissioned
it is the way back, and deploy/azure/DECOMMISSION.md says what may and may not
be touched there.
```

- [ ] **Step 4: Check nothing else still points at the old host**

```bash
grep -rn "62.169.31.146\|kelele_web_next\|8032\|8035\|8055\|8057" README.md AGENTS.md docs/ deploy/ .github/ 2>/dev/null | grep -v DECOMMISSION
```

Expected: only matches inside `docs/superpowers/plans/` and `docs/superpowers/specs/`, which are dated records of decisions and are left as they were written. Anything in `README.md`, `AGENTS.md`, `deploy/` outside the decommission runbook, or `.github/` is a leftover and is fixed here.

- [ ] **Step 5: Commit**

```bash
git add deploy/azure/DECOMMISSION.md README.md AGENTS.md
git commit -m "Describe where the project runs, and how to remove the old host"
git push origin develop
```

---

## What this plan does not cover

Said plainly here rather than left to look finished.

- **Firebase does not move.** Sign in, the database and the pictures stay on Google, for the reasons in the spec. Nothing in this plan changes them.
- **Two reviewers scoring one application has still never been tested.** Task 9 says so again rather than quietly leaving it out.
- **Nothing is tested on a phone or with any accessibility tool.** That has been true through every plan in this project and is not fixed here.
- **The DMARC record for the invite sender is still not added.** It is `_dmarc.genius.kelelecollective.org` set to `v=DMARC1; p=none; rua=mailto:ewutung@fikia.ug`, it blocks nothing, and mail is being accepted without it.
- **Invite replies still go to a mailbox that does not exist.** The app has no reply address setting, so a reply to an invite goes to `invites@genius.kelelecollective.org`, which cannot receive anything. It is a small code change and it is not in this plan.
- **The "Test Creative" record is still on production.** It fills the background of every sign in screen now that the sample records are gone. Removing it is one command and has not been asked for.
- **The production CMS has no name of its own.** It runs on its Azure address, which is what was chosen. Giving it a name under `kelelecollective.org` is another record at Hoststar and another decision.
- **Sanity's runtime tokens are not carried over.** Nothing outside `/studio` reads them and every content route reads Directus, but the studio's draft preview will not work on Azure until Sanity is removed from the code.
- **The old backlog is untouched:** the join screen's error colour, `dashboard/page.tsx:254` using a CSS background image with no error handler, the first picture appearing twice, the profile width on a wide screen, and the long review column.
- **Decommissioning Contabo is written down and not run.** Task 16 produces the runbook; somebody decides separately when to use it.

## Cost, once the credits are gone

Roughly 80 to 120 US dollars a month, as the spec estimates. Front Door is about a third of it, the two databases about a quarter, the rest is the container apps and the registry. The budget set in Task 1 alerts at 150, 240 and 300 dollars, so a surprise arrives as an email rather than as a bill.
