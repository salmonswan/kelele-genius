<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Environments

Two environments, both on the shared Contabo host. `develop` deploys staging
(`genius-staging.fikia.app`), `main` deploys production
(`genius.kelelecollective.org`). See README.md for the full table.

Work goes to `develop` first. Do not push directly to `main` without the change
having run on staging.

Local development points at the `kelele-genius-staging` Firebase project.
Never repoint it at `kelele-genius`.

The host runs more than thirty unrelated sites behind one nginx and one Docker
daemon. Reload nginx, never restart it. Never prune Docker volumes or networks
there.
