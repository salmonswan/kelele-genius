#!/usr/bin/env bash
# Applies scripts/cms-schema.mjs to one CMS, with the secrets read from pass
# into the script's environment only. Usage: scripts/cms-apply.sh staging|prod
set -euo pipefail
case "${1:-}" in
  staging) cms=https://cms-staging.fikia.app site=https://genius-staging.fikia.app env=staging ;;
  prod) cms=https://genius-cms.kelelecollective.org site=https://genius.kelelecollective.org env=prod ;;
  *) echo "Usage: scripts/cms-apply.sh staging|prod" >&2; exit 2 ;;
esac
p=fikia/kelele-cms
CMS_URL=$cms CMS_SITE_URL=$site \
  CMS_ADMIN_TOKEN="$(pass show "$p/admin-token-$env")" \
  CMS_REVALIDATE_SECRET="$(pass show "$p/revalidate-secret-$env")" \
  CMS_PREVIEW_SECRET="$(pass show "$p/preview-secret-$env")" \
  node "$(dirname "$0")/cms-schema.mjs"
