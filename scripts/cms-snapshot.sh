#!/usr/bin/env bash
# Refreshes deploy/cms/schema/snapshot.yaml from the staging Directus.
#
#   scripts/cms-snapshot.sh
#
# The snapshot is committed to git, and a collection's preview address carries
# the preview secret in its query string. So the new file is fetched to a
# temporary path, checked, and only then moved into place. If the check finds a
# secret the temporary file is deleted and the committed snapshot is left
# exactly as it was.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
target="$here/deploy/cms/schema/snapshot.yaml"
scratch="$(mktemp)"
trap 'rm -f "$scratch"' EXIT

container="kelele-cms-directus-staging"

ssh newvps "docker exec $container npx directus schema snapshot --yes /tmp/snapshot.yaml
docker cp $container:/tmp/snapshot.yaml /root/kelele_cms/snapshot.yaml
docker exec $container rm /tmp/snapshot.yaml"

rsync -az root@62.169.31.146:/root/kelele_cms/snapshot.yaml "$scratch"
ssh newvps 'rm /root/kelele_cms/snapshot.yaml'

# The refusal. A preview address looks like
# https://site/api/preview/enable?key=<secret>&redirect=/about, so any "key="
# in the file means a secret is about to be committed.
#
# Line numbers only, never the lines themselves. An earlier version printed
# each match, which meant the one command whose whole job is to keep the secret
# out of the repository printed it into the terminal, the scrollback and
# whatever was reading either. Saying where it is tells you as much.
if grep -q 'key=' "$scratch"; then
  echo "Refusing to update the snapshot: it carries a preview secret."
  echo "Lines: $(grep -c 'key=' "$scratch") of them, at $(grep -n 'key=' "$scratch" | cut -d: -f1 | tr '\n' ' ')"
  echo ""
  echo "This is expected: every collection has a preview address and each one"
  echo "ends in ?key=<secret>. A schema export cannot be committed while that"
  echo "is true. Edit the model in scripts/cms-schema.mjs instead, which is the"
  echo "source of truth, and leave the committed snapshot as it stands."
  echo ""
  echo "The committed snapshot at $target has not been touched."
  exit 1
fi

mv "$scratch" "$target"
# mktemp creates the file readable only by its owner. The snapshot is committed
# and holds nothing private, so give it the mode the rest of the repo has.
chmod 644 "$target"
trap - EXIT
echo "Updated $target"
