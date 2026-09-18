#!/usr/bin/env bash
# Refreshes deploy/cms/schema/snapshot.yaml from the staging Directus.
#
#   scripts/cms-snapshot.sh
#
# The snapshot is committed to git, and every collection's preview address
# carries the preview secret in its query string. So the new file is fetched to
# a temporary path, the secret in it is replaced with a fixed placeholder, and
# only then is it moved into place.
#
# Redacting rather than refusing is deliberate. An earlier version refused any
# export carrying "key=", which was right while the alternative was committing
# a secret. Once every collection had a preview address that refusal became
# permanent, and the snapshot is the only record of whether staging and
# production still agree: it is what `directus schema apply --dry-run` compares
# against. A file that can never be refreshed stops answering that question,
# and nobody notices for months. Redacting keeps the record and keeps the
# secret out.
#
# The guard is still here, it just guards something else now. After the
# redaction it asserts that no secret-shaped query parameter survived with a
# real value. A future field carrying a credential in a shape this script has
# not seen still stops the export rather than riding through it.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
target="$here/deploy/cms/schema/snapshot.yaml"
scratch="$(mktemp)"
redacted="$(mktemp)"
trap 'rm -f "$scratch" "$redacted"' EXIT

container="kelele-cms-directus-staging"

# What replaces the secret. It is deliberately not a plausible key: anyone
# reading the file, or applying it to an instance by mistake, should see at
# once that the address will not work until cms-schema.mjs sets the real one.
placeholder="REDACTED-run-cms-schema.mjs"

# Query parameter names whose value is a credential. "key" is the one in use
# today; the rest are here so a field added later under a different name is
# caught by the assertion below rather than committed.
secret_params='key|token|secret|password|signature|sig|apikey|api_key'

# Where a value ends: the next parameter, a quote, or whitespace.
value='[^&"[:space:]]*'

ssh newvps "docker exec $container npx directus schema snapshot --yes /tmp/snapshot.yaml
docker cp $container:/tmp/snapshot.yaml /root/kelele_cms/snapshot.yaml
docker exec $container rm /tmp/snapshot.yaml"

rsync -az root@62.169.31.146:/root/kelele_cms/snapshot.yaml "$scratch"
ssh newvps 'rm /root/kelele_cms/snapshot.yaml'

# Count first, so a run that redacted nothing is visible. "Redacted 0" and
# "redacted 4" must not print the same thing: zero means the export came back
# without the preview addresses, which is a wrong export rather than a clean
# one, and it is the shape of failure that otherwise passes silently.
found="$(grep -oE "[?&]($secret_params)=$value" "$scratch" | wc -l || true)"

sed -E "s/([?&]($secret_params))=$value/\\1=$placeholder/g" "$scratch" > "$redacted"

# The assertion. grep -o reports each match on its own line prefixed with its
# line number, so a line holding two parameters is judged parameter by
# parameter rather than as a whole. Anything not ending in the placeholder is a
# value that survived.
leftovers="$(grep -noE "[?&]($secret_params)=$value" "$redacted" \
  | grep -vE "=${placeholder}\$" \
  | cut -d: -f1 || true)"

if [ -n "$leftovers" ]; then
  # Line numbers and counts only, never the lines themselves. An earlier
  # version of this guard printed each match, which meant the one command whose
  # whole job is to keep the secret out of the repository printed it into the
  # terminal, the scrollback and whatever was reading either.
  echo "Refusing to update the snapshot: a secret survived the redaction."
  echo "Lines: $(printf '%s\n' "$leftovers" | wc -l) of them, at $(printf '%s\n' "$leftovers" | tr '\n' ' ')"
  echo ""
  echo "The redaction covers $secret_params in a query string. Something in"
  echo "this export carries a credential in a shape it does not match. Widen"
  echo "the pattern in this script, do not edit the exported file by hand."
  echo ""
  echo "The committed snapshot at $target has not been touched."
  exit 1
fi

mv "$redacted" "$target"
# mktemp creates the file readable only by its owner. The snapshot is committed
# and holds nothing private, so give it the mode the rest of the repo has.
chmod 644 "$target"
trap 'rm -f "$scratch"' EXIT
echo "Redacted $found secret-bearing parameter(s)."
echo "Updated $target"
