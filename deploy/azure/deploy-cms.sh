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
source "$HERE/env/names.sh"
VAULT="$(vault_name "$ENV")"

who="$(az account show --query user.name -o tsv)"
if [ "$who" != "ewutung@fikia.ug" ]; then echo "Signed in as $who. Refusing."; exit 2; fi
az account set --subscription "$SUBSCRIPTION"

uami_id="$(az identity show -g "$GROUP" -n "id-genius-$ENV" --query id -o tsv)"
cae_id="$(az containerapp env show -g "$GROUP" -n "cae-genius-$ENV" --query id -o tsv)"
cae_domain="$(az containerapp env show -g "$GROUP" -n "cae-genius-$ENV" --query properties.defaultDomain -o tsv)"
vault_uri="$(az keyvault show -g "$GROUP" -n "$VAULT" --query properties.vaultUri -o tsv)"
pg_fqdn="$(az postgres flexible-server show -g "$GROUP" -n "pg-genius-$ENV" --query fullyQualifiedDomainName -o tsv)"
storage="$(az storage account list -g "$GROUP" --query "[0].name" -o tsv)"

# Staging keeps the address it has today, under fikia.app, where DNS can be
# changed by script. Production moved to genius-cms.kelelecollective.org on
# 2026-11-05 (a CNAME and an asuid TXT record at Hoststar). Before that it had
# only its long Azure address, editors were never given it, and they kept
# publishing into the old Contabo CMS, which the live site no longer read.
#
# The custom domain and its managed certificate are attached outside the
# template (az containerapp hostname add, then bind), and cms.bicep does not
# list them. If a run of this script removes the domain, attach it again:
#   az containerapp hostname add  -g rg-genius-prod -n ca-genius-cms-prod --hostname genius-cms.kelelecollective.org
#   az containerapp hostname bind -g rg-genius-prod -n ca-genius-cms-prod --hostname genius-cms.kelelecollective.org \
#     --environment cae-genius-prod --validation-method CNAME
if [ "$ENV" = "staging" ]; then
  public_url="https://cms-staging.fikia.app"
  site_url="https://genius-staging.fikia.app"
  min=0; max=1
else
  public_url="https://genius-cms.kelelecollective.org"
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
