# CMS Design

Date: 2026-08-04
Status: approved, pending implementation plan

## Problem

Editorial content is hardcoded in TSX. The About page carries its intro
paragraph, five FAQ entries and two team members as module constants, and
`/blog` renders the literal string "Coming soon." Every wording change is a
commit, a review and a deploy, so non-technical staff cannot touch any of it and
there is no blog at all.

## Goals

- Non-technical people publish blog posts and edit marketing copy unaided.
- Published changes appear on the live site without a deploy.
- Staging edits cannot alter live content.
- One source of truth per piece of content.

## Non-goals

- Legal pages. Terms and Privacy stay in code (see Decision 3).
- Creator directory curation. Different problem, different data, own project.
- Scheduled publishing, multi-language, per-editor roles beyond what the
  Sanity plan provides.

## Decisions

1. **Sanity, studio embedded at `/studio`.** Chosen over self-hosted Payload
   and a custom Firestore admin. Payload needs its own Postgres, which means a
   new container on a host that currently cannot allocate a Docker network, plus
   backups we would own. A custom Firestore admin means building a rich-text
   editor, draft states, image upload and preview by hand: the most work, and
   the option most likely to end up half-finished. Sanity needs nothing new on
   the server because the studio is a route in this app.

2. **Free plan, with the upgrade trigger written down.** Free gives 20 seats,
   2 datasets, 10k documents, 1M CDN requests and 250k API requests per month.
   Traffic here will not approach those. Two free-plan limitations are accepted
   deliberately:
   - **Datasets are public.** The project id is inlined in the client bundle by
     necessity, so anyone who reads it can query the dataset. Published posts
     are public anyway; the real consequence is that **unpublished drafts are
     publicly readable**. An unreleased post is not secret.
   - **Only Administrator and Viewer roles exist.** Viewer cannot edit, so every
     editor is an Administrator and can also change schemas and invite users.

   **Upgrade trigger:** move to Growth ($15 per seat per month) when either a
   draft must genuinely stay confidential before publication, or someone needs
   edit access without administrative rights. Upgrading requires no migration.

3. **Legal pages stay in code.** Terms and Privacy change rarely, the diff is
   reviewable, and git gives a defensible record of exactly what was published
   when. On the free plan there is also no way to grant "may edit blog but not
   legal", which reinforces the decision.

4. **Two datasets mirroring the two environments.** `production` and `staging`,
   the same isolation principle as the Firebase split. This consumes both
   datasets the free plan allows, leaving none spare.

## Content models

Four types, kept small.

**post**
- `title` (string, required)
- `slug` (slug, required, generated from title)
- `excerpt` (text)
- `coverImage` (image, with alt text)
- `body` (Portable Text)
- `publishedAt` (datetime)
- `authorName` (string)

**aboutPage** (singleton)
- `intro` (Portable Text)

**faq**
- `question` (string, required)
- `answer` (Portable Text, required)
- `order` (number)

**teamMember**
- `name` (string, required)
- `initials` (string)
- `role` (string)
- `order` (number)

FAQ answers are Portable Text rather than plain strings because the existing
"How do I get a Genius profile?" answer contains an inline link to `/apply`.
Modelling it as a string would silently drop that link during migration.

## Architecture

### Studio

`next-sanity` mounts the studio at `/studio` in this app. Sanity handles studio
login with its own accounts, unrelated to Firebase Auth. Editors are invited by
email and never see Firebase.

`src/proxy.ts` must exclude `/studio` from its matcher. It currently redirects
every unmatched path to `/coming-soon` when that flag is on, and redirects
unauthenticated users away from protected routes. Without the exclusion,
editors are bounced out of the CMS with no way in.

### Reading content

Pages fetch server-side through a Sanity client with cache tags per document
type. Draft preview uses Next's draft mode so editors can view unpublished work
before it goes live.

### Revalidation

A Sanity webhook calls a route handler in this app on publish, which revalidates
the affected cache tags. This is load bearing: without it, published changes
would not appear until the next deploy, which defeats the entire purpose. The
webhook is authenticated with a shared secret.

### Environment variables

Build time, inlined into the client bundle, so they become new `ARG` lines in
the Dockerfile and new `build.args` entries in `docker-compose.yml`:
- `NEXT_PUBLIC_SANITY_PROJECT_ID`
- `NEXT_PUBLIC_SANITY_DATASET` (`production` or `staging`)

Runtime only, supplied through `env_file` and never as build args:
- `SANITY_API_READ_TOKEN` (drafts and preview)
- `SANITY_REVALIDATE_SECRET` (webhook authentication)

Both server `.env` files gain all four keys. This follows the existing rule that
a missing environment value must stop the deploy rather than resolve to empty.

## Migration

Existing copy moves into Sanity verbatim: the intro paragraph, all five FAQ
entries including the inline `/apply` link, and both team members. Copy is
ported, never rewritten.

The hardcoded constants (`INTRO_PARAGRAPH`, `FAQ_ITEMS`, `TEAM`) are deleted in
the same change that starts reading from Sanity. Two copies of the FAQ that can
drift is worse than either alone.

## Implementation note

`AGENTS.md` states this Next.js version has breaking changes from what is in
training data, and requires reading `node_modules/next/dist/docs/` before
writing code. That applies especially to draft mode and cache revalidation,
which are exactly the APIs that have changed recently, and to `proxy.ts`, which
is this version's renamed middleware.

## Verification

- An editor with only a Sanity login publishes a blog post and it appears on the
  live site with no deploy and no developer involvement.
- Editing the About intro in Sanity changes the live About page.
- The FAQ renders all five entries, and the `/apply` link inside the fourth
  answer still works.
- A draft post is visible in preview and absent from the public blog index.
- Staging and production read different datasets: a staging edit does not change
  production content.
- `/studio` is reachable when `NEXT_PUBLIC_COMING_SOON=true` and does not
  redirect to `/coming-soon`.
- Terms and Privacy still render from code, unchanged.

## Risks

- **Public drafts.** Accepted per Decision 2. Anyone with the project id can
  read unpublished posts.
- **Every editor is an administrator.** Accepted per Decision 2. An editor can
  change schemas or invite users.
- **Webhook is a single point of failure.** If it stops working, the site
  silently serves stale content while the studio shows the change as published.
  The verification step above must be re-run after any change to the route
  handler or the webhook configuration.
- **Both free datasets are consumed.** Any future need for a third dataset,
  such as a scratch environment, forces an upgrade.
