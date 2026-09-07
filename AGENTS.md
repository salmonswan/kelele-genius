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

# Content (CMS)

The studio lives at `/studio` and must stay excluded from the matcher in
`src/proxy.ts`. Without that exclusion the coming-soon gate redirects editors
to `/coming-soon` and they cannot reach the CMS at all.

`/api/revalidate` is exempt from basic auth in the staging nginx vhost on
purpose. The route verifies the webhook signature itself, so it doesn't need
the basic auth layer in front of it.

The content routes (`/about`, `/blog`, `/blog/[slug]`) render per request on
purpose. Do not add caching back to `src/sanity/lib/fetch.ts` or make those
routes static without re-verifying end to end that a publish still reaches
the live page. Tag invalidation itself is fine (`revalidateTag` and
`revalidatePath` were confirmed working against the real standalone server):
the frozen page came from `useCdn: true` reading Sanity's CDN, which is
eventually consistent, so a re-render triggered by the publish webhook could
refetch the still-stale value and cache it for a full hour. If caching is
reintroduced, fix that race first, for example `useCdn: false` on the
published path or `cacheMode: 'noStale'`. See README's "How publishing
reaches the live site" for the full account.

A Sanity fetch failure during `next build` is handled by `isProductionBuildPhase`
in `src/sanity/lib/fetch.ts`, which throws instead of swallowing it so the
failure fails the build rather than baking an error page into static HTML.
This guard is currently dormant insurance: all three content routes are
dynamic, so none of them renders at build time and the build-phase branch
never runs today. Do not delete it; it protects the moment any of these
routes goes back to being prerendered.

Local development reads the `staging` Sanity dataset. Never repoint it at
`production`.
