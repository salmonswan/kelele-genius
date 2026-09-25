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
  # Staging must not turn up in search results. Nothing sits in front of the
  # app on Azure, so this is the only place it can be asked for now.
  noindex="true"
  min=0; max=2
else
  ENVFILE="$ROOT/.env.production"
  # Both are overridable while production is being tested on its own Azure
  # address, before the switch. Left unset, these are the real values, so a
  # plain run of this script always puts production back the way it should be.
  site_url="${SITE_URL_OVERRIDE:-https://genius.kelelecollective.org}"
  allowlist="${ALLOWLIST_OVERRIDE:-*}"
  noindex=""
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
               inviteAllowlist="$allowlist" frontDoorId="${fdid:-}" noindex="$noindex" \
               minReplicas="$min" maxReplicas="$max" \
  --query "properties.outputs.fqdn.value" -o tsv
