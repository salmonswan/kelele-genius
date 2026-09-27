#!/usr/bin/env bash
# One place that answers "what is this environment's key vault called".
#
# Key vault names have to be unique across the whole of Azure, not just this
# subscription, so a plain name can be taken by a stranger. kv-genius-prod
# was, which is why production's vault is named differently from staging's.
# The name lives in the environment's .bicepparam file because that is the
# file the Bicep templates already read, so there is only one value to change.
# Every script asks here instead of building the name out of the environment.
# The callers are bash, which sets BASH_SOURCE. The fallback to $0 is what
# lets this be sourced from an interactive zsh to check an answer by hand.
NAMES_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)"

vault_name() {
  local env="$1"
  local file="$NAMES_DIR/$env.bicepparam"
  if [ ! -f "$file" ]; then
    echo "No parameter file for '$env' at $file" >&2
    return 1
  fi
  local name
  name="$(sed -n "s/^param kvName = '\(.*\)'\$/\1/p" "$file")"
  if [ -z "$name" ]; then
    echo "$file has no 'param kvName' line, so the vault name is unknown" >&2
    return 1
  fi
  printf '%s\n' "$name"
}
