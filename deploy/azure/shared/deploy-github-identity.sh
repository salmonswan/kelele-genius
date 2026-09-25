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
  # A second run finds the assignment already there, which is not a failure.
  # Anything else is, so the result is read back rather than assumed: a right
  # that silently failed to be granted turns into a deploy that fails much
  # later, in GitHub, with a message about the wrong thing.
  az role assignment create --assignee-object-id "$principal" --assignee-principal-type ServicePrincipal \
    --role Contributor --scope "$app_id" --output none 2>/dev/null || true
  have="$(az role assignment list --assignee "$principal" --scope "$app_id" \
          --query "[?roleDefinitionName=='Contributor'] | length(@)" -o tsv)"
  if [ "$have" = "0" ]; then
    echo "Could not give the identity Contributor on ca-genius-web-$env. Stopping."
    exit 1
  fi
  echo "can update ca-genius-web-$env"
done

echo
echo "Put these three in GitHub. None of them is secret."
echo "AZURE_CLIENT_ID=$client"
echo "AZURE_TENANT_ID=$tenant"
echo "AZURE_SUBSCRIPTION_ID=$SUBSCRIPTION"
