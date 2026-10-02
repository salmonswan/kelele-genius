#!/usr/bin/env bash
# Puts Front Door in front of the production website, with the invite rate
# limit and the secret header the app checks for. Then waits until the invite
# routes answer through it. Safe to run again.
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

export ORIGIN_HOST="$origin" WORKSPACE_ID="$workspace"
out="$(az deployment group create \
  --resource-group "$GROUP" \
  --name "frontdoor-$(date +%Y%m%d%H%M%S)" \
  --parameters "$HERE/frontdoor.bicepparam" \
  --query "properties.outputs" -o json)"

endpoint="$(echo "$out" | python3 -c 'import json,sys; print(json.load(sys.stdin)["endpointHostName"]["value"])')"
token="$(echo "$out" | python3 -c 'import json,sys; print(json.load(sys.stdin)["domainValidationToken"]["value"])')"
state="$(echo "$out" | python3 -c 'import json,sys; print(json.load(sys.stdin)["domainValidationState"]["value"])')"

echo
echo "Front Door endpoint: https://$endpoint"
echo "Domain validation:   $state"
echo
echo "Add this one record at Hoststar. It changes nothing about the live site."
echo "  Type:  TXT"
echo "  Name:  _dnsauth.genius.kelelecollective.org"
echo "  Value: $token"

# An empty body is turned away before the count, so this writes nothing and
# uses none of anyone's allowance. 404 means the app did not see the secret
# header yet. One try every 20 seconds stays under Front Door's own limit.
#
# A new rule reaches Front Door's servers one by one. On 2026-10-02 that took
# about ten minutes, and one server still answered 404 after another had
# answered 400. So wait up to twenty minutes, and ask for three good answers
# in a row before calling it ready.
echo
echo "Waiting for the invite routes to answer through Front Door ..."
good=0
for i in $(seq 1 60); do
  code="$(curl -s -o /dev/null -w '%{http_code}' -X POST "https://$endpoint/api/invites/check" \
          -H 'Content-Type: application/json' -d '{}' || echo 000)"
  echo "  try $i: $code"
  if [ "$code" = "400" ]; then good=$((good + 1)); else good=0; fi
  if [ "$good" -ge 3 ]; then echo "Ready."; exit 0; fi
  sleep 20
done
echo "Not ready after twenty minutes. The last answer was $code."
echo "404 means the app is not seeing the secret header. 503 means the app's own settings are wrong."
exit 1
