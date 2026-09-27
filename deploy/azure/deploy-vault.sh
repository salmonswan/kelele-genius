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
HERE="$(cd "$(dirname "$0")" && pwd)"
source "$HERE/env/names.sh"
VAULT="$(vault_name "$ENV")"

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
