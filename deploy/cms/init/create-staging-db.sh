#!/bin/sh
# Postgres runs this once, on first boot, only while the data volume is empty.
# It creates the staging database beside the production one so two Directus
# instances can share a single Postgres container.
set -e
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
  CREATE DATABASE directus_staging OWNER directus;
SQL
