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
source "$HERE/env/names.sh"
VAULT="$(vault_name "$ENV")"

who="$(az account show --query user.name -o tsv)"
if [ "$who" != "ewutung@fikia.ug" ]; then echo "Signed in as $who. Refusing."; exit 2; fi
az account set --subscription "$SUBSCRIPTION"

uami_id="$(az identity show -g "$GROUP" -n "id-genius-$ENV" --query id -o tsv)"
cae_id="$(az containerapp env show -g "$GROUP" -n "cae-genius-$ENV" --query id -o tsv)"
vault_uri="$(az keyvault show -g "$GROUP" -n "$VAULT" --query properties.vaultUri -o tsv)"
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
status="Unknown"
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
