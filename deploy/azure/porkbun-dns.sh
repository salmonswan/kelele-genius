#!/usr/bin/env bash
# Creates or replaces one record on fikia.app.
#
#   ./porkbun-dns.sh CNAME cms-staging ca-genius-cms-staging.example.azurecontainerapps.io
#   ./porkbun-dns.sh TXT   asuid.cms-staging 0123456789ABCDEF
#
# Keys come from pass and go into the request body on standard input. They are
# never arguments and never printed.
set -euo pipefail

TYPE="${1:-}"; NAME="${2:-}"; CONTENT="${3:-}"
[ -n "$TYPE" ] && [ -n "$NAME" ] && [ -n "$CONTENT" ] || {
  echo "Usage: $0 TYPE name content"; exit 2; }

API="https://api.porkbun.com/api/json/v3"
DOMAIN="fikia.app"

# Read the two keys once, into this script's own environment. A locked GPG
# agent hands back an empty string rather than failing, and an empty key would
# make every delete below quietly match nothing while the create fails far from
# the cause. Check for it here instead.
KEY="$(pass show fikia/porkbun/api-key)"
SECRET="$(pass show fikia/porkbun/secret-key)"
if [ -z "$KEY" ] || [ -z "$SECRET" ]; then
  echo "A Porkbun key came back empty. Unlock the GPG agent and run this again."
  echo "Nothing was changed."
  exit 2
fi

auth() {  # prints the two key fields, for use inside a JSON body
  printf '"apikey":"%s","secretapikey":"%s"' "$KEY" "$SECRET"
}

# Remove whatever is on this name and type today. A stale A record pointing at
# Contabo beside a new CNAME is the failure this avoids. A TXT record shares a
# name with the record it verifies, so the two kinds never clear each other.
if [ "$TYPE" = "TXT" ]; then
  kinds="TXT"
else
  kinds="A AAAA CNAME ALIAS"
fi

for t in $kinds; do
  ids="$(curl -s "$API/dns/retrieveByNameType/$DOMAIN/$t/$NAME" --data @- <<JSON \
        | python3 -c 'import json,sys; d=json.load(sys.stdin); print("\n".join(r["id"] for r in d.get("records",[])))'
{$(auth)}
JSON
)"
  for id in $ids; do
    echo "removing old $t on $NAME"
    curl -s "$API/dns/delete/$DOMAIN/$id" --data @- >/dev/null <<JSON
{$(auth)}
JSON
  done
done

result="$(curl -s "$API/dns/create/$DOMAIN" --data @- <<JSON
{$(auth),"name":"$NAME","type":"$TYPE","content":"$CONTENT","ttl":"600"}
JSON
)"
echo "$result" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d["status"]); sys.exit(0 if d["status"]=="SUCCESS" else 1)'
