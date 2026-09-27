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
