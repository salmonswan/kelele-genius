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
