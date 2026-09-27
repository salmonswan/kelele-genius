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
    ./deploy-vault.sh staging          # group and vault
    ./put-secrets.sh staging           # fills the vault from pass
    ./deploy-env.sh staging            # network, database, storage, identity
    ./put-secrets.sh staging           # again, for the storage key
    ./deploy-cms.sh staging            # Directus
    ./deploy-web.sh staging            # builds the image, then the app

Then the same with `prod`.

## Secrets

Nothing secret is in this folder. `put-secrets.sh` reads from `pass` on the
laptop and writes into the environment's key vault. The container apps read
the vault with their own managed identity, so no secret is ever in a file on
a server, in GitHub, or in an image layer.
