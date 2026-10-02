#!/usr/bin/env bash
# Sends wrong invite codes to one site, each on its own connection, and
# counts the answers. It only reads: a wrong code changes no invite.
#
#   scripts/check-invite-limit.sh https://genius-staging.fikia.app 20
#   EXPECT_PASS=5 scripts/check-invite-limit.sh https://genius-staging.fikia.app 20
#   EXPECT_PASS=0 scripts/check-invite-limit.sh <site> 3 -H 'X-Forwarded-For: 203.0.113.9'
#
# Anything after the count is handed to curl.
set -euo pipefail

BASE="${1:-}"
COUNT="${2:-20}"
if [ "$#" -ge 2 ]; then shift 2; else shift "$#"; fi

case "$BASE" in
  https://genius-staging.fikia.app|https://genius-prod-a2bka5cecacyc2gs.z02.azurefd.net|http://localhost:3000) ;;
  *)
    echo "Usage: $0 <site> [count] [curl options]"
    echo "The site must be staging, production's Front Door address, or http://localhost:3000."
    exit 2 ;;
esac

body="$(mktemp)"
trap 'rm -f "$body"' EXIT

pass=0; app=0; edge=0; other=0
for i in $(seq 1 "$COUNT"); do
  code="$(curl -s -o "$body" -w '%{http_code}' -X POST "$BASE/api/invites/check" \
          -H 'Content-Type: application/json' -d '{"code":"ZZZZ-ZZZZ"}' "$@" || echo 000)"
  if [ "$code" = "400" ]; then
    pass=$((pass + 1)); what="let in"
  elif [ "$code" = "429" ] && grep -q "rate-limited" "$body"; then
    app=$((app + 1)); what="refused by the app"
  elif [ "$code" = "429" ]; then
    edge=$((edge + 1)); what="refused by Front Door"
  else
    other=$((other + 1)); what="unexpected: $(head -c 200 "$body")"
  fi
  echo "  $i: $code $what"
done

echo "let in: $pass, refused by the app: $app, refused by Front Door: $edge, unexpected: $other"

if [ "$other" -ne 0 ]; then echo "FAIL: unexpected answers."; exit 1; fi
if [ -n "${EXPECT_PASS:-}" ] && [ "$pass" -ne "$EXPECT_PASS" ]; then
  echo "FAIL: expected $EXPECT_PASS let in, saw $pass."
  exit 1
fi
echo "OK"
