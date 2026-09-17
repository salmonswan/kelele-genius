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
# https://site/api/preview?key=<secret>&collection=posts&id=<id>, so any "key="
# in the file means a secret is about to be committed. Clear the preview
# address in Directus, or strip the value here by hand, and run this again.
if grep -n 'key=' "$scratch"; then
  echo ""
  echo "Refusing to update the snapshot: the lines above carry a preview secret."
  echo "The committed snapshot at $target has not been touched."
  exit 1
fi

mv "$scratch" "$target"
# mktemp creates the file readable only by its owner. The snapshot is committed
# and holds nothing private, so give it the mode the rest of the repo has.
chmod 644 "$target"
trap - EXIT
echo "Updated $target"
