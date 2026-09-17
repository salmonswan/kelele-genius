# Directus CMS Design

Date: 2026-09-17
Status: approved in chat, pending user review of this document

## Problem

The Sanity trial has ended. The project dropped to Sanity's free plan and the
site still works, but the free plan has no editor role: a person who edits copy
must be an Administrator, which also lets them delete datasets and tokens. The
free plan also caps the project at 2 datasets and 2 webhooks, both of which we
already use in full, so there is no room to grow.

The decision is to replace Sanity with a self-hosted Directus.

## What we are replacing

Sanity currently provides four things:

1. An editing app at `/studio`, embedded in the Next.js site.
2. Four content types: the About page, FAQ entries, team members, blog posts.
3. A preview of unpublished edits, through draft mode and the Presentation tool.
4. A webhook per dataset that calls `/api/revalidate` so a publish reaches the
   live page within seconds.

The content itself is small: 1 About page, 5 FAQ entries, 2 team members, 0
blog posts and 0 images.

## Goals

- Editors get a real editor role that cannot delete the project.
- Editors can see their unpublished changes before anyone else does.
- Publishing reaches the live page without a deploy, as it does today.
- The About, Blog and blog post pages look and behave exactly as they do now.
- No other site on the shared server is disturbed.

## Non-goals

- Click to edit on the page itself. Directus offers this through a visual editor
  library. It needs edit markers through every content component and keeps
  needing them as pages change. Split screen preview is enough.
- Moving any Firebase data. Creators, users and waitlist stay where they are.
- Changing how the About and blog pages look.
- Rebuilding the blog. There are no posts yet.

## Decisions

1. **Replace Sanity outright rather than run both.** With one page, 5 FAQs and
   2 people, a gradual migration behind a switch would cost more than it saves.

2. **Two Directus containers and one Postgres, in one Docker project.** Two
   instances against one Postgres is the ordinary arrangement, it keeps one
   database container instead of two, and one compose project is one thing to
   deploy and back up.

   An earlier draft of this decision said the CMS had to take the empty
   `anchorpoint-fleet_default` network because the server could not create
   another one. That was wrong, and the correction was verified on the server
   on 2026-09-17. Docker cannot AUTO-ALLOCATE a network, because its default
   address pools are fully subnetted. A network that names its own subnet
   skips the allocator entirely. Seven networks on that host already do this,
   including this project's own staging site on `10.201.0.0/24`, and a probe
   network created at `10.95.0.0/24` and removed again succeeded. So the CMS
   creates its own network on an unused 10.x address range, the same way the
   website's compose file already does, and `anchorpoint-fleet_default` is
   left alone.

3. **Postgres, not SQLite.** SQLite would avoid a container, but the user chose
   to keep the staging and production split, and two Directus instances against
   one Postgres is the ordinary arrangement. Each instance gets its own
   database inside that one Postgres.

4. **The editor lives at its own address, not inside the site.** Directus ships
   its own app, so the embedded `/studio` route is deleted rather than replaced.
   Directus is reached at `cms.fikia.app` and `cms-staging.fikia.app`, proxied
   by the shared nginx like every other site on the host. We control that DNS
   through Porkbun, so nothing waits on a registrar.

5. **Rich text becomes HTML, cleaned before it renders.** Sanity stores rich
   text as Portable Text, a structured format with its own renderer. Directus
   stores HTML from its editor. The site sanitises that HTML and renders it,
   keeping the current typography classes.

6. **Publishing reuses `/api/revalidate`.** The route already maps a content
   type to cache tags and paths. Only how the request is authenticated changes:
   Sanity signs the body, while Directus sends a shared secret in a header.

7. **Preview uses Directus Live Preview.** Directus shows the real page in a
   split pane beside the fields, with desktop and mobile widths. It refreshes
   when the editor saves, not as they type.

## Version and licensing

**Directus is pinned to `directus/directus:11.17.4`.** The major version is
load-bearing, for two separate reasons:

- **Directus 12 Core cannot express "the public sees published items only".**
  That single rule is the whole point of the draft and published split here.
  Without it every unpublished draft is readable by anyone who asks the API,
  on an address that has to be public because the editor lives there.
- **Directus 11 needs no licence key.** Version 11 is under the Business
  Source License, free to self-host for an organisation of Kelele's size, and
  it reads no licence variable at all. Version 12 moved to a different licence
  and takes a `LICENSE_KEY`.

An earlier draft of this spec said the user had to apply for an Open
Innovation Grant key before anything could start. That was written against
Directus 12 and does not apply to the pinned version. There is no key, no
activation count, and no prerequisite: the implementation can start straight
away.

This is not a guess. The same shared server already runs
`directus/directus:11.17.4` for another project, with no licence variable in
its environment, answering `{"status":"ok"}` on `/server/health`. That
instance is the working template this plan copies.

Staying on 11 means no upstream security patches once 11 stops being
supported. Revisit the version when Directus 12 can express a published-only
public read, or when 11 stops receiving fixes, whichever comes first.

## What runs on the server

One Docker project, `kelele-cms`, at `/root/kelele_cms`, with three containers:

| Container | Purpose | Reachable at |
|---|---|---|
| `postgres` | Holds both Directus databases | inside the project only |
| `directus-prod` | Live editing | `127.0.0.1:8055` |
| `directus-staging` | Rehearsal editing | `127.0.0.1:8057` |

Ports 8055 and 8057 were confirmed free. 8056 is taken by another site.

Both Directus containers bind to loopback only, so nothing is exposed except
through nginx. Each gets its own vhost with a certificate from the certbot
already installed on the host.

Neither CMS address carries HTTP basic auth. Directus's own login is the gate,
with nginx rate limiting `/auth/` to five attempts a minute per address. This
copies the vhost already serving the other project's Directus on this host. A
basic auth wall in front would also block the site's own server-to-server
reads and the publish callback, which is a failure that looks like an empty
page rather than a refusal.

Volumes: one for Postgres data, one for uploaded files per instance. Uploads
must not share a volume, or staging edits would alter live files.

Required settings per Directus instance: `SECRET`, `PUBLIC_URL`, the `DB_*`
connection settings, and the initial `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Every
secret is generated on the server and stored in `pass`, never in the repo.
`CONTENT_SECURITY_POLICY_DIRECTIVES__FRAME_SRC` is set to the matching site
address, so Directus may show the site inside its preview pane.

The compose file lives in the repo under `deploy/cms/` so it is reviewable, but
it is a separate Docker project from the website and is never brought up by the
website's deploy. The website's own deploy must not touch it.

## Content model

Four collections, mirroring the current Sanity schema so the pages need no
redesign.

- **About page**, a single item: intro rich text, and the ordering of the FAQ
  and team sections as they are today.
- **FAQ entry**: question, answer rich text, sort order.
- **Team member**: name, role, photo, short bio, sort order.
- **Blog post**: title, slug, excerpt, cover image, body rich text, published
  date.

FAQ entries, team members and blog posts get a `status` field with `draft` and
`published`. The site shows only published items to the public, and drafts only
in preview.

**The About page does not get a status field, and this is a real loss against
Sanity.** Sanity kept a draft as a separate document, so the published version
stayed live while an edit was in progress. Directus stores one row. A status
field on a one-row collection would not hide an unpublished edit; setting it to
draft would blank the live About page. So an edit to the About heading or intro
is live the moment the editor saves it. That copy is two fields and changes
rarely, which is why this is acceptable rather than good. It must be written
down where an editor will meet it, not only here.

Three roles in Directus: an administrator for the user, an editor that can read
and write content and nothing else, and a preview account whose only power is
to read drafts through a token the site holds. The editor's limits are the
point of the whole move, so they are verified rather than assumed.

## The site

The Sanity code is replaced by a smaller equivalent under `src/cms/`:

| Today | Becomes |
|---|---|
| `src/sanity/lib/client.ts` | `src/cms/client.ts`, a typed fetch wrapper |
| `src/sanity/lib/fetch.ts` | `src/cms/fetch.ts`, published and draft reads |
| `src/sanity/lib/queries.ts` | `src/cms/queries.ts`, Directus REST queries |
| `src/sanity/lib/tags.ts` | `src/cms/tags.ts`, unchanged in shape |
| `src/sanity/schemaTypes/*` | nothing; the model lives in Directus |
| `src/app/studio/**` | deleted |
| `src/components/content/rich-text.tsx` | renders sanitised HTML |

`src/sanity/lib/fetch.ts` carries a guard that fails the build when a content
read fails during `next build`, so a broken read cannot bake an error page into
static HTML. That guard moves across unchanged. AGENTS.md records why it exists.

The three content routes keep rendering per request. AGENTS.md explains why, and
that reasoning does not change with the source of the content.

Images move from Sanity's image service to Directus files. The site reads them
from the Directus address, which is added to the allowed image hosts in
`next.config.ts`. There are no images today, so nothing needs converting.

## Preview

1. Each collection in Directus gets a preview address, for example
   `https://genius.kelelecollective.org/blog/{{slug}}?preview=true`.
2. The site's preview route checks a shared preview key, turns on draft mode and
   redirects to the page, which is what `/api/draft-mode/enable` does today.
3. In draft mode the site reads drafts as well as published items.
4. The site allows Directus to show it in a frame, through a
   `Content-Security-Policy: frame-ancestors` header naming only the matching
   Directus address. Staging site allows staging Directus, live allows live.

The existing `/api/draft-mode/disable` route stays, including its guard against
being used to redirect somewhere off the site.

## Publishing

A Directus flow runs when an item is created, updated or deleted. It sends the
collection name to `/api/revalidate` with a shared secret in a header. The route
maps that to cache tags and paths and expires them, exactly as it does now. Every
branch logs, and an unmapped collection returns a success response with
`revalidated: false` plus an error line, so a silent miss is impossible.

The current signature check from `next-sanity` is replaced by a constant-time
comparison of the shared secret. The secret lives in `pass` and in the server
environment.

## Moving the content

A script reads the published content from Sanity's public API and writes it into
Directus through the Directus API, for the About page, the 5 FAQ entries and the
2 team members. It is idempotent, reports a count, and refuses to run unless the
target Directus address matches the one passed to it. Every item is then checked
by eye against the live site, which takes minutes at this size.

## Cutover and rollback

1. Directus goes up and is filled while Sanity keeps serving both sites.
2. Staging switches first. The About and Blog pages are checked, a publish is
   timed from save to live page, and preview is checked as an editor.
3. Production switches only after staging is right.
4. The Sanity code, dependencies and keys are removed in a separate commit,
   after production has run on Directus.

Rollback before step 4 is a revert and a redeploy, because the Sanity code and
its datasets are still in place. After step 4 it is a revert of that commit.
The Sanity project is left in place, not deleted, until the user says otherwise.

## Verification

Each item is a check to run, not a claim to make.

- An editor account can change copy and cannot delete a collection or a user.
- A draft is invisible on the public page and visible in preview.
- A save in Directus reaches the live page, with the time it took recorded.
- The About page shows the intro, all 5 FAQ entries and both team members.
- A blog post created in Directus appears at `/blog` and at its own address.
- Rich text renders with the same headings, links and spacing as today.
- A page whose content is missing returns 404, not a server error.
- With Directus stopped, the site still serves its pages rather than failing,
  and `next build` fails loudly rather than baking an error page.
- The other sites on the server are unaffected: container count and nginx
  vhosts are counted before and after.

## Risks

- **The version is pinned and cannot simply be bumped.** Moving to Directus 12
  loses the published-only public read this design depends on. A version bump
  is a design change, not a patch.
- **We now own updates and backups.** Directus and Postgres need patching, and
  the Postgres volume needs a backup that someone has restored at least once.
  Sanity did this for us.
- **Memory.** Two Directus instances take roughly half a gigabyte together on a
  server with about 14GB free. Comfortable, but not free.
- **HTML instead of structured text.** Pasting from a word processor can carry
  odd markup into a page. Sanitising on render limits the damage, and the
  editor's own formatting is the normal path.
