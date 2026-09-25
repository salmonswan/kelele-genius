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
