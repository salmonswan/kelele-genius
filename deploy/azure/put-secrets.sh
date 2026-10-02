#!/usr/bin/env bash
# Fills one environment's key vault from pass and from the two local Firebase
# key files. Prints names and lengths, never values. Safe to run again: writing
# the same value makes a new version and changes nothing else.
set -euo pipefail

ENV="${1:-}"
case "$ENV" in
  prod|staging) ;;
  *) echo "Usage: $0 prod|staging"; exit 2 ;;
esac

GROUP="rg-genius-$ENV"
HERE="$(cd "$(dirname "$0")" && pwd)"
source "$HERE/env/names.sh"
VAULT="$(vault_name "$ENV")"

if [ "$ENV" = "prod" ]; then
  SA_FILE="$HOME/.config/kelele/service-account.json"
  EXPECT_PROJECT="kelele-genius"
else
  SA_FILE="$HOME/.config/kelele/service-account-staging.json"
  EXPECT_PROJECT="kelele-genius-staging"
fi

who="$(az account show --query user.name -o tsv)"
if [ "$who" != "ewutung@fikia.ug" ]; then
  echo "Signed in as $who. Refusing."
  exit 2
fi

# A key file for the wrong project would point a whole environment at the wrong
# Firebase, silently, and only show up as missing data. Check before writing.
got="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["project_id"])' "$SA_FILE")"
if [ "$got" != "$EXPECT_PROJECT" ]; then
  echo "$SA_FILE is for $got, expected $EXPECT_PROJECT. Refusing."
  exit 2
fi

scratch="$(mktemp -d /dev/shm/kv.XXXXXX)"
chmod 700 "$scratch"
trap 'rm -rf "$scratch"' EXIT

put_from_file() {  # name, path
  local name="$1"
  local path="$2"
  local size
  size="$(wc -c < "$path")"
  # Refuse rather than write nothing. An empty secret is the worst outcome
  # available: the vault holds it, every reader treats it as configured, and
  # the failure surfaces far away from the cause. A locked GPG agent produces
  # exactly this, so it has to be caught here.
  if [ "$size" -eq 0 ]; then
    echo "  $name: EMPTY. Refusing to write it. Nothing was changed for this name."
    return 1
  fi
  az keyvault secret set --vault-name "$VAULT" --name "$name" --file "$path" --output none
  echo "  $name: $size bytes"
}

# printf is a shell builtin, so the value never becomes another process's
# argument. The command substitution strips the trailing newline that pass
# adds, which inside a connection string or a password is a fault that only
# shows up as a failed sign in much later.
# One `local` per name on purpose. Bash 5.3 declares every name in a `local`
# list before assigning any of them, so `f="$scratch/$name"` on the same line
# reads a declared-but-unset `name` and `set -u` stops the script.
put_from_pass() {  # name, pass-entry
  local name="$1"
  local entry="$2"
  local f="$scratch/$name"
  ( umask 077; printf '%s' "$(pass show "$entry")" > "$f" )
  put_from_file "$name" "$f"
  rm -f "$f"
}

echo "Writing into $VAULT:"
put_from_file firebase-service-account "$SA_FILE"
put_from_pass azure-email-connection-string kelele/azure/email-connection-string
put_from_pass cms-db-password             "fikia/kelele-cms/postgres-password"
put_from_pass cms-directus-secret         "fikia/kelele-cms/directus-secret-$ENV"
put_from_pass cms-admin-password          "fikia/kelele-cms/admin-password-$ENV"
put_from_pass cms-preview-token           "fikia/kelele-cms/preview-token-$ENV"
put_from_pass cms-preview-secret          "fikia/kelele-cms/preview-secret-$ENV"
put_from_pass cms-revalidate-secret       "fikia/kelele-cms/revalidate-secret-$ENV"

# Front Door sits in front of production only.
if [ "$ENV" = "prod" ]; then
  put_from_pass front-door-origin-secret kelele/azure/front-door-origin-secret
fi

# The storage account does not exist until deploy-env.sh has run, so this part
# is skipped the first time and picked up on the second. Directus 11 reads blob
# storage with an account key; it has no managed identity driver.
account="$(az storage account list -g "$GROUP" --query "[0].name" -o tsv 2>/dev/null || true)"
if [ -n "$account" ]; then
  f="$scratch/cms-storage-key"
  ( umask 077; printf '%s' "$(az storage account keys list -g "$GROUP" -n "$account" --query '[0].value' -o tsv)" > "$f" )
  put_from_file cms-storage-key "$f"
  rm -f "$f"
else
  echo "  cms-storage-key: skipped, no storage account yet. Run this again after deploy-env.sh."
fi
