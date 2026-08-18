# CMS (Sanity) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Non-technical editors publish blog posts and edit About/FAQ/team copy from a studio embedded at `/studio`, and published changes reach the live site without a deploy.

**Architecture:** Sanity Content Lake holds the content; the Sanity Studio is a route inside this Next app (`/studio`), so nothing new runs on the server. Pages fetch server-side through a thin `sanityFetch` wrapper that tags every cached response, and a Sanity webhook calls `/api/revalidate` on publish to invalidate those tags. Two datasets, `production` and `staging`, mirror the two app environments exactly as the Firebase projects do.

**Tech Stack:** Next.js 16.2.4 (App Router, standalone output), `next-sanity` 13, `sanity` 6 (embedded studio), `@sanity/image-url`, Portable Text, vitest, Docker Compose, nginx, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-08-04-cms-design.md`

## Global Constraints

- No em dashes or en dashes in any file content, comment, commit message, or PR body. Regular hyphen, comma, parentheses, colon, or a new sentence instead.
- No Claude/AI/LLM references in commit messages.
- Work goes to `develop` first. Every push to `develop` deploys staging; every push to `main` deploys production. Do not push to `main` until the change has run on staging.
- Local development points at the `staging` Sanity dataset and the `kelele-genius-staging` Firebase project. Never repoint local at `production` or `kelele-genius`.
- Server is `root@62.169.31.146`, shared with more than thirty unrelated sites. `nginx -s reload`, never `restart`. Never run `docker system prune`, `docker volume prune`, or remove any volume.
- File transfers use `rsync`, never `scp`.
- Env files are never committed (`.gitignore` covers `.env*`) and never rsynced. Any rsync using `--delete` MUST keep `--exclude='.env'`.
- Never change or rotate an existing credential without asking the user first.
- `NEXT_PUBLIC_*` values are inlined into the client bundle at build time. Changing one requires a rebuild, not a restart.
- Read the relevant guide under `node_modules/next/dist/docs/` before writing code that touches draft mode, caching, revalidation, or `src/proxy.ts`. This Next version differs from training data.
- This project does not use Cache Components (`cacheComponents` is not set in `next.config.ts`), so the caching model is the one in `node_modules/next/dist/docs/01-app/02-guides/caching-without-cache-components.md`: `fetch` is NOT cached by default, and caching is opted into per request with `next: { tags, revalidate }`.
- Production: `genius.kelelecollective.org`, `127.0.0.1:8032`, `/root/kelele_web_next`, container `kelele-web-next`, Firebase `kelele-genius`, Sanity dataset `production`.
- Staging: `genius-staging.fikia.app`, `127.0.0.1:8035`, `/root/kelele_web_next_staging`, container `kelele-web-next-staging`, Firebase `kelele-genius-staging`, Sanity dataset `staging`. It sits behind nginx basic auth.

## Deviations from the spec

Two, both deliberate. Neither changes a spec decision.

1. **`aboutPage` gains a `heading` field.** The spec models `aboutPage` with only `intro`, but the About page's `<h1>` ("The Genius Platform for Discovering Verified Creatives in Uganda with Ease.") is marketing copy sitting directly above the intro paragraph. Leaving the headline in code while the paragraph under it is editable defeats the stated goal and invites an immediate follow-up. One extra string field.

2. **No homepage content model.** The spec's Goals mention homepage marketing copy. There is none: `src/app/(app)/page.tsx` renders the creator directory, and `/coming-soon` has exactly one piece of copy ("Join the Waitlist") over a baked image. Nothing to model. Recorded here so nobody goes hunting for it.

Also worth recording as a deliberate omission: `defineLive` / the Sanity Live Content API is NOT used. It holds an SSE connection per visitor, which on the free plan's 250k API request budget is a real risk. Webhook-driven `revalidateTag` is the spec's decision and it costs nothing per visitor.

## Prerequisites (blockers, owned by the user)

Task 1 cannot start without these. All of them happen at `https://www.sanity.io/manage` in a browser, because creating a project requires the user's login.

- **A Sanity account**, then a project. Note the **project ID** (8 characters, looks like `abc12xyz`). The project is created with a `production` dataset.
- **Both API tokens**, created under Project -> API -> Tokens:
  - one **Viewer** token, used as `SANITY_API_READ_TOKEN` (drafts and preview).
  - one **Editor** token, used only by the one-off migration script in Task 5, passed inline on the command line and never written into any `.env`.
- **A webhook secret**: any long random string, generated with `openssl rand -hex 32`. Used as `SANITY_REVALIDATE_SECRET` and pasted into both webhook definitions in Task 8 and Task 9.

Ask the user for the project ID and both tokens when Task 1 starts. Do not invent placeholder values: an empty `NEXT_PUBLIC_SANITY_PROJECT_ID` fails the Docker build guard by design.

---

### Task 1: Dependencies, environment plumbing, and the second dataset

Nothing user-visible changes. This task exists so that every later task can assume the Sanity environment variables are present in all three environments. It must land first: the moment a later commit imports `src/sanity/env.ts`, a build without those variables fails, and pushing to `develop` deploys staging automatically.

Order matters inside this task. The server `.env` files are updated BEFORE the code that requires them is pushed.

**Files:**
- Modify: `package.json` (dependencies, `test` script)
- Create: `vitest.config.ts`
- Create: `sanity.cli.ts`
- Create: `src/sanity/require-env.ts`
- Create: `src/sanity/require-env.test.ts`
- Create: `src/sanity/env.ts`
- Modify: `next.config.ts` (add `cdn.sanity.io` to `images.remotePatterns`)
- Modify: `Dockerfile` (two new ARGs, mirrored to ENV, added to the empty-value guard)
- Modify: `docker-compose.yml` (two new `build.args`)
- Modify: `.env.example`
- Modify: `.env.local` (local, gitignored)
- Modify (on the server, not in git): `/root/kelele_web_next/.env` and `/root/kelele_web_next_staging/.env`

**Interfaces:**
- Produces: `src/sanity/require-env.ts` exporting `required(name: string, value: string | undefined): string`. It lives in its own module because `src/sanity/env.ts` throws at import time when the variables are absent, and a unit test that imports `env.ts` would trip that throw before reaching the assertion.
- Produces: `src/sanity/env.ts` exporting `projectId: string`, `dataset: string`, `apiVersion: string`, `getReadToken(): string`. Every later task imports from here and never reads `process.env` for Sanity values directly.
- Produces: `npm test` running vitest, used by Tasks 3 and 5.

- [ ] **Step 1: Collect the prerequisites from the user**

Ask for the Sanity project ID, the Viewer token, and the webhook secret. Do not proceed without the project ID.

- [ ] **Step 2: Install the dependencies**

```bash
npm install next-sanity@^13.3.3 sanity@^6.9.2 @sanity/image-url@^2.1.1 @portabletext/react@^7.0.1 styled-components@^6.5.3 server-only
npm install -D vitest@^4.1.11
```

`styled-components` is a required peer of `sanity`. `@portabletext/react` is already a transitive dependency of `next-sanity`; declaring it directly is honest, since our components import from it. `sanity` and `styled-components` are runtime dependencies, not dev dependencies, because the studio route is part of the production build. `server-only` is not bundled with Next and is not currently installed; Task 3's fetch wrapper imports it so that accidentally pulling a module holding an API token into a client component fails the build instead of shipping.

- [ ] **Step 3: Add the test script**

In `package.json`, add to `scripts`:

```json
"test": "vitest run"
```

- [ ] **Step 4: Create the vitest config**

Create `vitest.config.ts`:

```ts
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests cover pure logic only: the environment guard, the webhook tag
// mapping, and the migrated copy fixtures. Everything else in this feature is
// verified end to end against a real dataset, because a green unit suite says
// nothing about whether a publish actually reaches the live page.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "scripts/**/*.test.mjs"],
  },
});
```

- [ ] **Step 5: Write the failing test for the environment guard**

The guard lives in its own module rather than in `env.ts`. `env.ts` calls it at module scope, so it throws on import whenever the variables are absent, and vitest does not run with this app's `.env.local` loaded. A test importing `env.ts` would die at the import line, before any assertion.

Create `src/sanity/require-env.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { required } from "./require-env";

describe("required", () => {
  it("returns the value when it is set", () => {
    expect(required("NEXT_PUBLIC_SANITY_PROJECT_ID", "abc12xyz")).toBe("abc12xyz");
  });

  it("throws when the value is undefined", () => {
    expect(() => required("NEXT_PUBLIC_SANITY_DATASET", undefined)).toThrow(
      /NEXT_PUBLIC_SANITY_DATASET/,
    );
  });

  it("throws when the value is an empty string", () => {
    expect(() => required("NEXT_PUBLIC_SANITY_DATASET", "")).toThrow(
      /NEXT_PUBLIC_SANITY_DATASET/,
    );
  });
});
```

- [ ] **Step 6: Run the test to verify it fails**

Run: `npm test`
Expected: FAIL, cannot resolve `./require-env`.

- [ ] **Step 7: Create the environment modules**

Create `src/sanity/require-env.ts`:

```ts
export function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}. Set it in .env.local locally, and in the server .env before deploying.`,
    );
  }
  return value;
}
```

Create `src/sanity/env.ts`:

```ts
import { required } from "./require-env";

// NEXT_PUBLIC_* values are inlined by Next at build time, which only works for
// literal property accesses. Never assemble one of these names from a variable.
export const projectId = required(
  "NEXT_PUBLIC_SANITY_PROJECT_ID",
  process.env.NEXT_PUBLIC_SANITY_PROJECT_ID,
);

export const dataset = required(
  "NEXT_PUBLIC_SANITY_DATASET",
  process.env.NEXT_PUBLIC_SANITY_DATASET,
);

// Pinned deliberately. Bumping it can change query semantics, so it is an
// edit somebody makes on purpose, not a value that drifts with the calendar.
export const apiVersion = "2026-08-01";

// Runtime only, and absent at build time by design, so it is never `required`
// here. Read it through this function rather than at module scope so nothing
// can capture an empty value during the build. The routes that need it check
// for it and fail loudly.
export function getReadToken(): string {
  return process.env.SANITY_API_READ_TOKEN ?? "";
}
```

- [ ] **Step 8: Run the test to verify it passes**

Run: `npm test`
Expected: PASS, 3 tests.

- [ ] **Step 9: Create the Sanity CLI config**

Create `sanity.cli.ts`:

```ts
import { defineCliConfig } from "sanity/cli";

// Gives the `sanity` CLI its project context so commands like
// `npx sanity dataset list` work from the repo root.
//
// This deliberately does NOT import src/sanity/env.ts. That module throws when
// the variables are absent, and the Sanity CLI does not load this app's
// .env.local, so importing it would make every CLI command fail with a missing
// variable error instead of doing its job. The project id is not a secret: it
// is inlined in the client bundle and appears in every API URL. The literal is
// the fallback so the commands work from any shell.
export default defineCliConfig({
  api: {
    projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ?? "<project id>",
    dataset: process.env.NEXT_PUBLIC_SANITY_DATASET ?? "staging",
  },
});
```

Replace `<project id>` with the real value from the prerequisites.

- [ ] **Step 10: Add the Sanity values to `.env.local`**

Append to `.env.local` (gitignored, local only, points at staging):

```
NEXT_PUBLIC_SANITY_PROJECT_ID=<project id from the user>
NEXT_PUBLIC_SANITY_DATASET=staging
SANITY_API_READ_TOKEN=<viewer token from the user>
SANITY_REVALIDATE_SECRET=<webhook secret from the user>
```

- [ ] **Step 11: Create the `staging` dataset**

```bash
npx sanity@latest login
npx sanity@latest dataset create staging --visibility public
npx sanity@latest dataset list
```

Expected: `production` and `staging` both listed. `--visibility public` is not a choice, it is the only option the free plan offers, and the spec accepts it (Decision 2).

- [ ] **Step 12: Add `cdn.sanity.io` to the image allowlist**

In `next.config.ts`, add to `images.remotePatterns`:

```ts
      {
        protocol: "https",
        hostname: "cdn.sanity.io",
      },
```

- [ ] **Step 13: Add the build args to the Dockerfile**

In `Dockerfile`, after the existing `ARG NEXT_PUBLIC_COMING_SOON=false` line:

```dockerfile
ARG NEXT_PUBLIC_SANITY_PROJECT_ID
ARG NEXT_PUBLIC_SANITY_DATASET
```

After the existing `ENV NEXT_PUBLIC_COMING_SOON=$NEXT_PUBLIC_COMING_SOON` line:

```dockerfile
ENV NEXT_PUBLIC_SANITY_PROJECT_ID=$NEXT_PUBLIC_SANITY_PROJECT_ID
ENV NEXT_PUBLIC_SANITY_DATASET=$NEXT_PUBLIC_SANITY_DATASET
```

And extend the empty-value guard loop so it reads:

```dockerfile
RUN for v in NEXT_PUBLIC_FIREBASE_API_KEY NEXT_PUBLIC_FIREBASE_APP_ID \
             NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID NEXT_PUBLIC_FIREBASE_PROJECT_ID \
             NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET \
             NEXT_PUBLIC_SANITY_PROJECT_ID NEXT_PUBLIC_SANITY_DATASET; do \
      eval "val=\$$v"; \
      if [ -z "$val" ]; then echo "ERROR: build arg $v is empty"; exit 1; fi; \
    done
```

`SANITY_API_READ_TOKEN` and `SANITY_REVALIDATE_SECRET` are deliberately NOT build args. They are runtime secrets, they arrive through `env_file`, and a build arg would bake them into an image layer.

- [ ] **Step 14: Add the build args to compose**

In `docker-compose.yml`, inside `services.web.build.args`, after the `NEXT_PUBLIC_COMING_SOON` line:

```yaml
        NEXT_PUBLIC_SANITY_PROJECT_ID: ${NEXT_PUBLIC_SANITY_PROJECT_ID:?set in .env}
        NEXT_PUBLIC_SANITY_DATASET: ${NEXT_PUBLIC_SANITY_DATASET:?set in .env}
```

- [ ] **Step 15: Document the new keys in `.env.example`**

Append:

```
# Which Sanity dataset this environment reads and the studio at /studio writes.
#   production -> production
#   staging    -> staging
#   local      -> staging
# Inlined into the client bundle at build time, so changing one needs a rebuild.
NEXT_PUBLIC_SANITY_PROJECT_ID=
NEXT_PUBLIC_SANITY_DATASET=

# Runtime only, never a build arg (a build arg would bake it into an image layer).
# Viewer token, used to read drafts in preview.
SANITY_API_READ_TOKEN=
# Shared secret that authenticates the Sanity publish webhook at /api/revalidate.
SANITY_REVALIDATE_SECRET=
```

- [ ] **Step 16: Write the four keys into both server `.env` files BEFORE pushing**

This is backwards compatible: extra keys in `.env` are ignored by the current build. Doing it now means the first push of this task still deploys.

```bash
ssh root@62.169.31.146 'cat >> /root/kelele_web_next_staging/.env' <<'ENVEOF'

NEXT_PUBLIC_SANITY_PROJECT_ID=<project id>
NEXT_PUBLIC_SANITY_DATASET=staging
SANITY_API_READ_TOKEN=<viewer token>
SANITY_REVALIDATE_SECRET=<webhook secret>
ENVEOF

ssh root@62.169.31.146 'cat >> /root/kelele_web_next/.env' <<'ENVEOF'

NEXT_PUBLIC_SANITY_PROJECT_ID=<project id>
NEXT_PUBLIC_SANITY_DATASET=production
SANITY_API_READ_TOKEN=<viewer token>
SANITY_REVALIDATE_SECRET=<webhook secret>
ENVEOF
```

Verify both, and confirm staging says `staging` while production says `production`:

```bash
ssh root@62.169.31.146 'grep SANITY /root/kelele_web_next_staging/.env /root/kelele_web_next/.env'
```

Getting these two the wrong way round is the single worst failure available in this whole plan: production would serve staging content and a staging edit would change the live site. Read the output, do not assume.

- [ ] **Step 17: Verify the real build passes**

Run: `npm run build`
Expected: success. Run the project's actual build command, not `npx tsc --noEmit`, because the deploy builds this way.

- [ ] **Step 18: Verify compose resolves with the new args**

```bash
docker compose --env-file .env.local config >/dev/null && echo "compose config OK"
```

- [ ] **Step 19: Commit**

```bash
git add package.json package-lock.json vitest.config.ts sanity.cli.ts \
        src/sanity/require-env.ts src/sanity/require-env.test.ts src/sanity/env.ts next.config.ts \
        Dockerfile docker-compose.yml .env.example
git commit -m "Add Sanity dependencies and environment plumbing"
```

- [ ] **Step 20: Push and confirm staging still deploys**

```bash
git push origin develop
gh run watch
```

Expected: the staging workflow goes green. If it fails on the Dockerfile guard, the server `.env` did not get the values in Step 16.

---

### Task 2: Content schemas and the embedded studio

Deliverable: an editor can open `http://localhost:3000/studio`, log in with a Sanity account, and create a blog post, an About page, FAQ entries and team members.

**Files:**
- Create: `src/sanity/schemaTypes/blocks.ts`
- Create: `src/sanity/schemaTypes/post.ts`
- Create: `src/sanity/schemaTypes/aboutPage.ts`
- Create: `src/sanity/schemaTypes/faq.ts`
- Create: `src/sanity/schemaTypes/teamMember.ts`
- Create: `src/sanity/schemaTypes/index.ts`
- Create: `src/sanity/structure.ts`
- Create: `sanity.config.ts`
- Create: `src/app/studio/[[...tool]]/layout.tsx`
- Create: `src/app/studio/[[...tool]]/page.tsx`
- Modify: `src/proxy.ts:35-38` (matcher)

**Interfaces:**
- Consumes: `projectId`, `dataset`, `apiVersion` from `src/sanity/env.ts` (Task 1).
- Produces: document types `post`, `aboutPage`, `faq`, `teamMember` and the array types `richText` and `postBody`. Task 3's GROQ queries and Task 4/5's renderers depend on these exact field names.

- [ ] **Step 1: Create the shared block member**

`richText` is used for the About intro and FAQ answers. `postBody` is the same thing plus inline images. Both are built from one block definition so their mark and style sets cannot drift.

Create `src/sanity/schemaTypes/blocks.ts`:

```ts
import { defineArrayMember, defineField, defineType } from "sanity";

// The default `block` type only accepts absolute URLs in a link annotation.
// The migrated FAQ answer links to /apply, so the href must allow relative
// paths. Modelling FAQ answers as plain strings would have dropped that link.
const blockMember = defineArrayMember({
  type: "block",
  styles: [
    { title: "Normal", value: "normal" },
    { title: "Heading", value: "h2" },
    { title: "Subheading", value: "h3" },
    { title: "Quote", value: "blockquote" },
  ],
  lists: [
    { title: "Bullet", value: "bullet" },
    { title: "Numbered", value: "number" },
  ],
  marks: {
    decorators: [
      { title: "Bold", value: "strong" },
      { title: "Italic", value: "em" },
    ],
    annotations: [
      defineArrayMember({
        name: "link",
        type: "object",
        title: "Link",
        fields: [
          defineField({
            name: "href",
            type: "url",
            title: "URL",
            validation: (rule) =>
              rule.required().uri({
                allowRelative: true,
                scheme: ["http", "https", "mailto", "tel"],
              }),
          }),
        ],
      }),
    ],
  },
});

export const richText = defineType({
  name: "richText",
  title: "Rich text",
  type: "array",
  of: [blockMember],
});

export const postBody = defineType({
  name: "postBody",
  title: "Body",
  type: "array",
  of: [
    blockMember,
    defineArrayMember({
      type: "image",
      options: { hotspot: true },
      fields: [
        defineField({
          name: "alt",
          type: "string",
          title: "Alt text",
          description: "Describes the image for screen readers and when it fails to load.",
        }),
      ],
    }),
  ],
});
```

- [ ] **Step 2: Create the post schema**

Create `src/sanity/schemaTypes/post.ts`:

```ts
import { defineField, defineType } from "sanity";

export const post = defineType({
  name: "post",
  title: "Blog post",
  type: "document",
  fields: [
    defineField({
      name: "title",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "slug",
      type: "slug",
      description: "The address of the post, for example /blog/my-first-post.",
      options: { source: "title", maxLength: 96 },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "excerpt",
      type: "text",
      rows: 3,
      description: "One or two sentences shown on the blog index.",
    }),
    defineField({
      name: "coverImage",
      type: "image",
      options: { hotspot: true },
      fields: [
        defineField({
          name: "alt",
          type: "string",
          title: "Alt text",
          description: "Describes the image for screen readers and when it fails to load.",
        }),
      ],
    }),
    defineField({ name: "body", type: "postBody" }),
    defineField({
      name: "publishedAt",
      title: "Published at",
      type: "datetime",
      initialValue: () => new Date().toISOString(),
    }),
    defineField({ name: "authorName", title: "Author", type: "string" }),
  ],
  orderings: [
    {
      title: "Newest first",
      name: "publishedAtDesc",
      by: [{ field: "publishedAt", direction: "desc" }],
    },
  ],
  preview: {
    select: { title: "title", subtitle: "authorName", media: "coverImage" },
  },
});
```

- [ ] **Step 3: Create the aboutPage, faq and teamMember schemas**

Create `src/sanity/schemaTypes/aboutPage.ts`:

```ts
import { defineField, defineType } from "sanity";

// Singleton. The structure in src/sanity/structure.ts pins it to the document
// id "aboutPage" and sanity.config.ts removes the create/delete/duplicate
// actions, so there can only ever be one.
export const aboutPage = defineType({
  name: "aboutPage",
  title: "About page",
  type: "document",
  fields: [
    defineField({
      name: "heading",
      type: "string",
      description: "The large headline at the top of the About page.",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "intro",
      type: "richText",
      description: "The paragraph under the headline.",
      validation: (rule) => rule.required(),
    }),
  ],
  preview: { select: { title: "heading" } },
});
```

Create `src/sanity/schemaTypes/faq.ts`:

```ts
import { defineField, defineType } from "sanity";

export const faq = defineType({
  name: "faq",
  title: "FAQ entry",
  type: "document",
  fields: [
    defineField({
      name: "question",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "answer",
      type: "richText",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "order",
      type: "number",
      description: "Lower numbers appear first.",
      validation: (rule) => rule.required().integer().min(0),
    }),
  ],
  orderings: [
    { title: "Display order", name: "orderAsc", by: [{ field: "order", direction: "asc" }] },
  ],
  preview: { select: { title: "question", subtitle: "order" } },
});
```

Create `src/sanity/schemaTypes/teamMember.ts`:

```ts
import { defineField, defineType } from "sanity";

export const teamMember = defineType({
  name: "teamMember",
  title: "Team member",
  type: "document",
  fields: [
    defineField({
      name: "name",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "initials",
      type: "string",
      description: "Shown in the circle above the name, for example TF.",
      validation: (rule) => rule.required().max(3),
    }),
    defineField({ name: "role", type: "string" }),
    defineField({
      name: "order",
      type: "number",
      description: "Lower numbers appear first.",
      validation: (rule) => rule.required().integer().min(0),
    }),
  ],
  orderings: [
    { title: "Display order", name: "orderAsc", by: [{ field: "order", direction: "asc" }] },
  ],
  preview: { select: { title: "name", subtitle: "role" } },
});
```

- [ ] **Step 4: Create the schema registry**

Create `src/sanity/schemaTypes/index.ts`:

```ts
import type { SchemaTypeDefinition } from "sanity";
import { postBody, richText } from "./blocks";
import { aboutPage } from "./aboutPage";
import { faq } from "./faq";
import { post } from "./post";
import { teamMember } from "./teamMember";

export const schemaTypes: SchemaTypeDefinition[] = [
  richText,
  postBody,
  post,
  aboutPage,
  faq,
  teamMember,
];
```

- [ ] **Step 5: Create the studio structure**

Create `src/sanity/structure.ts`:

```ts
import type { StructureResolver } from "sanity/structure";

// A named list rather than the default "everything" pane, so an editor opening
// the studio sees four labelled sections instead of a flat type list, and so
// the About page opens the one singleton document directly.
export const structure: StructureResolver = (S) =>
  S.list()
    .title("Content")
    .items([
      S.listItem()
        .title("Blog posts")
        .schemaType("post")
        .child(S.documentTypeList("post").title("Blog posts")),
      S.divider(),
      S.listItem()
        .title("About page")
        .id("aboutPage")
        .child(
          S.document().schemaType("aboutPage").documentId("aboutPage").title("About page"),
        ),
      S.listItem()
        .title("FAQ")
        .schemaType("faq")
        .child(S.documentTypeList("faq").title("FAQ")),
      S.listItem()
        .title("Team")
        .schemaType("teamMember")
        .child(S.documentTypeList("teamMember").title("Team")),
    ]);
```

- [ ] **Step 6: Create the studio config**

Create `sanity.config.ts` at the repo root:

```ts
import { defineConfig } from "sanity";
import { structureTool } from "sanity/structure";
import { dataset, projectId } from "./src/sanity/env";
import { schemaTypes } from "./src/sanity/schemaTypes";
import { structure } from "./src/sanity/structure";

export default defineConfig({
  basePath: "/studio",
  projectId,
  dataset,
  schema: { types: schemaTypes },
  plugins: [structureTool({ structure })],
  document: {
    // The About page is a singleton. Removing these actions stops an editor
    // creating a second one that no query would ever read.
    actions: (input, context) =>
      context.schemaType === "aboutPage"
        ? input.filter(({ action }) => action !== "duplicate" && action !== "delete")
        : input,
  },
});
```

The studio's workspace config takes no `apiVersion` (it is not a field on `SourceOptions` in this version). The pin in `src/sanity/env.ts` governs the read client, which is the side that queries content.

- [ ] **Step 7: Create the studio route**

Create `src/app/studio/[[...tool]]/layout.tsx`:

```tsx
import { NextStudioLayout } from "next-sanity/studio";

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return <NextStudioLayout>{children}</NextStudioLayout>;
}
```

Create `src/app/studio/[[...tool]]/page.tsx`:

```tsx
import { NextStudio } from "next-sanity/studio";
import config from "../../../../sanity.config";

// `metadata` from next-sanity sets robots: noindex and referrer: same-origin.
// Do not replace it with a hand-written metadata object.
export { metadata, viewport } from "next-sanity/studio";

export default function StudioPage() {
  return <NextStudio config={config} />;
}
```

The route deliberately sits outside the `(public)` group, so it does not get the marketing `AppShell` wrapped around a full-screen editor.

- [ ] **Step 8: Exclude `/studio` from the proxy**

Read `node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md` first.

In `src/proxy.ts`, the matcher currently reads:

```ts
export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|images|brand|profiles|portfolio).*)",
  ],
};
```

Change it to:

```ts
export const config = {
  matcher: [
    "/((?!api|studio|_next/static|_next/image|favicon.ico|images|brand|profiles|portfolio).*)",
  ],
};
```

Without this, `comingSoonMode` redirects every `/studio` request to `/coming-soon` and editors have no way into the CMS at all. The studio has its own Sanity login, so it is not left unguarded by this change.

- [ ] **Step 9: Add a proxy note**

Directly above `export const config` in `src/proxy.ts`, add:

```ts
// `studio` is excluded on purpose. The coming-soon gate redirects every
// unmatched path, and without this exclusion editors are bounced out of the
// CMS with no way back in. The studio is gated by Sanity's own login.
```

- [ ] **Step 10: Run the build**

Run: `npm run build`
Expected: success. The studio adds a large client chunk, so this build is noticeably slower than before. That is expected, not a fault.

- [ ] **Step 11: Verify the studio loads and accepts content**

```bash
npm run dev
```

Then in a browser:
1. Open `http://localhost:3000/studio`, log in with the Sanity account.
2. Confirm the left pane shows Blog posts, About page, FAQ, Team.
3. Create a post with a title, a slug, an excerpt, a cover image and a body paragraph. Publish it.
4. Open the About page item and confirm it opens one document directly rather than a list.
5. Confirm the FAQ answer editor offers a Link annotation and accepts `/apply` as an href.

A screenshot of the studio is the only proof the layout renders correctly under this app's global CSS. Tailwind's preflight and the studio's styled-components can conflict; if headings or inputs look broken, that is a real defect, not cosmetic.

- [ ] **Step 12: Verify the coming-soon gate does not swallow the studio**

```bash
NEXT_PUBLIC_COMING_SOON=true npm run dev
```

Visit `http://localhost:3000/studio`. Expected: the studio loads. Visit `http://localhost:3000/about`. Expected: redirect to `/coming-soon`. This is the exact failure the exclusion exists to prevent, so exercise it rather than reasoning about the regex.

- [ ] **Step 13: Commit**

```bash
git add src/sanity/schemaTypes src/sanity/structure.ts sanity.config.ts \
        src/app/studio src/proxy.ts
git commit -m "Add content schemas and embed the Sanity studio at /studio"
```

---

### Task 3: The read layer

No UI changes. This task produces the client, the queries, the cache tags and the fetch wrapper that Tasks 4, 5, 6 and 7 all sit on.

**Files:**
- Create: `src/sanity/lib/client.ts`
- Create: `src/sanity/lib/image.ts`
- Create: `src/sanity/lib/tags.ts`
- Create: `src/sanity/lib/tags.test.ts`
- Create: `src/sanity/lib/queries.ts`
- Create: `src/sanity/lib/fetch.ts`
- Create: `src/types/content.ts`

**Interfaces:**
- Consumes: `projectId`, `dataset`, `apiVersion`, `getReadToken` from `src/sanity/env.ts`.
- Produces:
  - `client: SanityClient` from `src/sanity/lib/client.ts`
  - `urlForImage(source: SanityImageSource): ImageUrlBuilder` from `src/sanity/lib/image.ts`
  - `TAG_POSTS = "sanity:posts"`, `TAG_ABOUT = "sanity:about"`, `tagsForType(type: string): string[]` from `src/sanity/lib/tags.ts`
  - `POSTS_QUERY`, `POST_QUERY`, `ABOUT_QUERY` from `src/sanity/lib/queries.ts`
  - `sanityFetch<T>({ query, params?, tags }): Promise<T>` from `src/sanity/lib/fetch.ts`
  - types `SanityImage`, `PostListItem`, `Post`, `FaqEntry`, `TeamMember`, `AboutContent` from `src/types/content.ts`

- [ ] **Step 1: Write the failing test for the tag mapping**

The webhook fires for every document type. Mapping the wrong type to no tag means a publish silently changes nothing on the live site, which is exactly the failure mode the spec calls out as the single point of failure.

Create `src/sanity/lib/tags.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { TAG_ABOUT, TAG_POSTS, tagsForType } from "./tags";

describe("tagsForType", () => {
  it("maps a post to the posts tag", () => {
    expect(tagsForType("post")).toEqual([TAG_POSTS]);
  });

  it("maps every type the about page reads to the about tag", () => {
    expect(tagsForType("aboutPage")).toEqual([TAG_ABOUT]);
    expect(tagsForType("faq")).toEqual([TAG_ABOUT]);
    expect(tagsForType("teamMember")).toEqual([TAG_ABOUT]);
  });

  it("returns no tags for a type it does not know", () => {
    expect(tagsForType("somethingNew")).toEqual([]);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test`
Expected: FAIL, cannot resolve `./tags`.

- [ ] **Step 3: Create the tag module**

Create `src/sanity/lib/tags.ts`:

```ts
// One tag per page's worth of content, not one per document. The About page
// reads three document types in a single query, so all three invalidate it.
export const TAG_POSTS = "sanity:posts";
export const TAG_ABOUT = "sanity:about";

// Any new document type must be added here. A type that falls through returns
// no tags, and /api/revalidate logs an error rather than reporting success for
// a publish that changed nothing.
export function tagsForType(type: string): string[] {
  switch (type) {
    case "post":
      return [TAG_POSTS];
    case "aboutPage":
    case "faq":
    case "teamMember":
      return [TAG_ABOUT];
    default:
      return [];
  }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test`
Expected: PASS, 6 tests total.

- [ ] **Step 5: Create the read client**

Create `src/sanity/lib/client.ts`:

```ts
import { createClient } from "next-sanity";
import { apiVersion, dataset, projectId } from "../env";

// Published reads go through Sanity's CDN, which is metered separately from
// the API request budget and is the cheaper of the two on the free plan.
// Draft reads override useCdn and perspective per request in fetch.ts.
export const client = createClient({
  projectId,
  dataset,
  apiVersion,
  useCdn: true,
  perspective: "published",
  stega: false,
});
```

- [ ] **Step 6: Create the image URL builder**

Create `src/sanity/lib/image.ts`:

```ts
import imageUrlBuilder from "@sanity/image-url";
import type { SanityImageSource } from "@sanity/image-url/lib/types/types";
import { dataset, projectId } from "../env";

const builder = imageUrlBuilder({ projectId, dataset });

export function urlForImage(source: SanityImageSource) {
  return builder.image(source).auto("format").fit("max");
}
```

- [ ] **Step 7: Create the content types**

Create `src/types/content.ts`:

```ts
import type { PortableTextBlock } from "@portabletext/react";

export interface SanityImage {
  _type: "image";
  asset?: { _ref: string; _type: "reference" };
  alt?: string;
  hotspot?: { x: number; y: number; height: number; width: number };
}

export interface PostListItem {
  _id: string;
  title: string;
  slug: string;
  excerpt?: string;
  publishedAt?: string;
  authorName?: string;
  coverImage?: SanityImage;
}

export interface Post extends PostListItem {
  body?: PortableTextBlock[];
}

export interface FaqEntry {
  _id: string;
  question: string;
  answer: PortableTextBlock[];
}

export interface TeamMember {
  _id: string;
  name: string;
  initials: string;
  role?: string;
}

export interface AboutContent {
  heading: string | null;
  intro: PortableTextBlock[] | null;
  faqs: FaqEntry[];
  team: TeamMember[];
}
```

- [ ] **Step 8: Create the queries**

Create `src/sanity/lib/queries.ts`:

```ts
import { defineQuery } from "next-sanity";

export const POSTS_QUERY = defineQuery(`
  *[_type == "post" && defined(slug.current)] | order(publishedAt desc) {
    _id, title, "slug": slug.current, excerpt, publishedAt, authorName, coverImage
  }
`);

export const POST_QUERY = defineQuery(`
  *[_type == "post" && slug.current == $slug][0] {
    _id, title, "slug": slug.current, excerpt, publishedAt, authorName, coverImage, body
  }
`);

// One query, one request. The About page needs three document types and
// splitting them into three fetches would triple its API cost for no gain.
export const ABOUT_QUERY = defineQuery(`{
  "heading": *[_type == "aboutPage"][0].heading,
  "intro": *[_type == "aboutPage"][0].intro,
  "faqs": *[_type == "faq"] | order(order asc) { _id, question, answer },
  "team": *[_type == "teamMember"] | order(order asc) { _id, name, initials, role }
}`);
```

- [ ] **Step 9: Create the fetch wrapper**

Read `node_modules/next/dist/docs/01-app/02-guides/caching-without-cache-components.md` and `node_modules/next/dist/docs/01-app/02-guides/draft-mode.md` before writing this.

Create `src/sanity/lib/fetch.ts`:

```ts
import "server-only";
import { draftMode } from "next/headers";
import type { QueryParams } from "next-sanity";
import { getReadToken } from "../env";
import { client } from "./client";

// Backstop only. The publish webhook is what makes an edit appear promptly;
// this hour guarantees the site cannot serve stale content forever if the
// webhook is misconfigured, deleted, or quietly failing.
const REVALIDATE_SECONDS = 3600;

export async function sanityFetch<T>({
  query,
  params = {},
  tags,
}: {
  query: string;
  params?: QueryParams;
  tags: string[];
}): Promise<T> {
  const { isEnabled } = await draftMode();

  if (isEnabled) {
    const token = getReadToken();
    if (!token) {
      // Loud on purpose. Silently falling back to published content would show
      // an editor the live page and let them believe they were previewing.
      throw new Error(
        "Draft mode is on but SANITY_API_READ_TOKEN is not set, so drafts cannot be read.",
      );
    }
    return client.fetch<T>(query, params, {
      token,
      perspective: "drafts",
      useCdn: false,
      stega: false,
      cache: "no-store",
    });
  }

  // In this Next version fetch is NOT cached by default. Passing next.revalidate
  // is what opts this request into the cache; the tags are what the publish
  // webhook invalidates.
  return client.fetch<T>(query, params, {
    perspective: "published",
    useCdn: true,
    stega: false,
    next: { tags, revalidate: REVALIDATE_SECONDS },
  });
}
```

- [ ] **Step 10: Verify the build and the tests**

```bash
npm test && npm run build
```

Expected: 6 tests pass, build succeeds.

- [ ] **Step 11: Commit**

```bash
git add src/sanity/lib src/types/content.ts
git commit -m "Add Sanity read client, queries, cache tags and fetch wrapper"
```

---

### Task 4: Blog index and post pages

Deliverable: a post published in the studio appears at `/blog` and at `/blog/<slug>`.

**Files:**
- Create: `src/components/content/rich-text.tsx`
- Create: `src/components/blog/post-card.tsx`
- Modify: `src/app/(public)/blog/page.tsx` (full rewrite)
- Create: `src/app/(public)/blog/[slug]/page.tsx`

**Interfaces:**
- Consumes: `sanityFetch`, `POSTS_QUERY`, `POST_QUERY`, `TAG_POSTS`, `urlForImage`, and the types from Task 3.
- Produces: `<RichText value={...} />` from `src/components/content/rich-text.tsx`, reused by the About page in Task 5.

- [ ] **Step 1: Create the Portable Text renderer**

Create `src/components/content/rich-text.tsx`:

```tsx
import Image from "next/image";
import Link from "next/link";
import { PortableText, type PortableTextComponents } from "@portabletext/react";
import type { PortableTextBlock } from "@portabletext/react";
import { urlForImage } from "@/sanity/lib/image";
import type { SanityImage } from "@/types/content";

const LINK_CLASS = "text-kelele-pink font-medium hover:underline";

// Paragraphs deliberately set no colour and no size. Both callers wrap this in
// a container that already sets them (the About intro and the FAQ accordion
// panel use different sizes), so inheriting keeps one renderer for both.
const components: PortableTextComponents = {
  block: {
    normal: ({ children }) => (
      <p className="leading-relaxed [&:not(:first-child)]:mt-4">{children}</p>
    ),
    h2: ({ children }) => (
      <h2 className="mt-10 font-heading font-bold text-2xl text-kelele-dark">{children}</h2>
    ),
    h3: ({ children }) => (
      <h3 className="mt-8 font-heading font-semibold text-xl text-kelele-dark">{children}</h3>
    ),
    blockquote: ({ children }) => (
      <blockquote className="mt-4 border-l-2 border-kelele-pink pl-4 italic">
        {children}
      </blockquote>
    ),
  },
  list: {
    bullet: ({ children }) => <ul className="mt-4 list-disc pl-6">{children}</ul>,
    number: ({ children }) => <ol className="mt-4 list-decimal pl-6">{children}</ol>,
  },
  listItem: {
    bullet: ({ children }) => <li className="mt-1 leading-relaxed">{children}</li>,
    number: ({ children }) => <li className="mt-1 leading-relaxed">{children}</li>,
  },
  marks: {
    link: ({ value, children }) => {
      const href = typeof value?.href === "string" ? value.href : "";
      if (!href) return <>{children}</>;
      if (href.startsWith("/")) {
        return (
          <Link href={href} className={LINK_CLASS}>
            {children}
          </Link>
        );
      }
      return (
        <a href={href} className={LINK_CLASS} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
      );
    },
  },
  types: {
    image: ({ value }: { value: SanityImage }) => {
      // No asset means the editor added an image block and never picked a file.
      // Rendering nothing is correct; a broken frame is not.
      if (!value?.asset) return null;
      return (
        <Image
          src={urlForImage(value).width(1440).url()}
          alt={value.alt ?? ""}
          width={1440}
          height={810}
          className="mt-6 h-auto w-full rounded-2xl"
        />
      );
    },
  },
};

export function RichText({ value }: { value: PortableTextBlock[] | null | undefined }) {
  if (!value || value.length === 0) return null;
  return <PortableText value={value} components={components} />;
}
```

- [ ] **Step 2: Create the post card**

Create `src/components/blog/post-card.tsx`:

```tsx
import Image from "next/image";
import Link from "next/link";
import { urlForImage } from "@/sanity/lib/image";
import type { PostListItem } from "@/types/content";

function formatDate(value: string | undefined) {
  if (!value) return null;
  // Kampala is the audience. Render in their timezone, never as raw UTC.
  return new Date(value).toLocaleDateString("en-GB", {
    timeZone: "Africa/Kampala",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function PostCard({ post }: { post: PostListItem }) {
  const published = formatDate(post.publishedAt);

  return (
    <Link
      href={`/blog/${post.slug}`}
      className="block overflow-hidden rounded-2xl border border-kelele-gray-border bg-white transition-shadow hover:shadow-md"
    >
      {post.coverImage?.asset ? (
        <Image
          src={urlForImage(post.coverImage).width(1200).height(630).url()}
          alt={post.coverImage.alt ?? ""}
          width={1200}
          height={630}
          className="h-48 w-full object-cover"
        />
      ) : null}
      <div className="p-6">
        <h2 className="font-heading font-semibold text-lg text-kelele-dark">{post.title}</h2>
        {post.excerpt ? (
          <p className="mt-2 text-sm text-kelele-gray-mid leading-relaxed">{post.excerpt}</p>
        ) : null}
        {published || post.authorName ? (
          <p className="mt-3 text-xs text-kelele-gray-mid">
            {[post.authorName, published].filter(Boolean).join(" - ")}
          </p>
        ) : null}
      </div>
    </Link>
  );
}
```

- [ ] **Step 3: Rewrite the blog index**

Replace the whole of `src/app/(public)/blog/page.tsx`:

```tsx
import { PostCard } from "@/components/blog/post-card";
import { sanityFetch } from "@/sanity/lib/fetch";
import { POSTS_QUERY } from "@/sanity/lib/queries";
import { TAG_POSTS } from "@/sanity/lib/tags";
import type { PostListItem } from "@/types/content";

export const metadata = {
  title: "Blog | Kelele Collective",
};

export default async function BlogPage() {
  const posts = await sanityFetch<PostListItem[]>({
    query: POSTS_QUERY,
    tags: [TAG_POSTS],
  });

  return (
    <div className="mx-auto max-w-[720px] px-6 py-16">
      <h1 className="font-heading font-bold text-3xl text-kelele-dark">Blog</h1>

      {posts.length === 0 ? (
        <p className="mt-4 text-kelele-gray-mid leading-relaxed">
          No posts yet.
        </p>
      ) : (
        <div className="mt-8 flex flex-col gap-6">
          {posts.map((post) => (
            <PostCard key={post._id} post={post} />
          ))}
        </div>
      )}
    </div>
  );
}
```

An empty dataset renders an empty state, never sample posts.

- [ ] **Step 4: Create the post detail page**

Create `src/app/(public)/blog/[slug]/page.tsx`:

```tsx
import Image from "next/image";
import { notFound } from "next/navigation";
import { RichText } from "@/components/content/rich-text";
import { sanityFetch } from "@/sanity/lib/fetch";
import { urlForImage } from "@/sanity/lib/image";
import { POST_QUERY } from "@/sanity/lib/queries";
import { TAG_POSTS } from "@/sanity/lib/tags";
import type { Post } from "@/types/content";

// In this Next version route params arrive as a Promise and must be awaited.
type Props = { params: Promise<{ slug: string }> };

async function getPost(slug: string) {
  return sanityFetch<Post | null>({
    query: POST_QUERY,
    params: { slug },
    tags: [TAG_POSTS],
  });
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) return { title: "Not found | Kelele Collective" };
  return {
    title: `${post.title} | Kelele Collective`,
    description: post.excerpt,
  };
}

export default async function PostPage({ params }: Props) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) notFound();

  const published = post.publishedAt
    ? new Date(post.publishedAt).toLocaleDateString("en-GB", {
        timeZone: "Africa/Kampala",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;

  return (
    <article className="mx-auto max-w-[720px] px-6 py-16">
      <h1 className="font-heading font-bold text-3xl text-kelele-dark leading-tight">
        {post.title}
      </h1>
      {published || post.authorName ? (
        <p className="mt-3 text-sm text-kelele-gray-mid">
          {[post.authorName, published].filter(Boolean).join(" - ")}
        </p>
      ) : null}

      {post.coverImage?.asset ? (
        <Image
          src={urlForImage(post.coverImage).width(1440).height(810).url()}
          alt={post.coverImage.alt ?? ""}
          width={1440}
          height={810}
          className="mt-8 h-auto w-full rounded-2xl"
          priority
        />
      ) : null}

      <div className="mt-8 text-kelele-gray-mid">
        <RichText value={post.body} />
      </div>
    </article>
  );
}
```

- [ ] **Step 5: Build and verify against the real dataset**

```bash
npm run build && npm run dev
```

With the post created in Task 2 still published in the `staging` dataset:
1. `http://localhost:3000/blog` shows the post card with its cover image and excerpt.
2. Clicking through reaches `/blog/<slug>` and the body renders with correct paragraph spacing.
3. `http://localhost:3000/blog/does-not-exist` returns the 404 page, not a crash.
4. Unpublish the post in the studio, hard reload `/blog` after 60 seconds or restart `npm run dev`, and confirm it disappears. This proves the `published` perspective is in force.
5. Re-publish it.

Look at the rendered pages, not just the status codes. A 200 with a broken layout is still broken.

- [ ] **Step 6: Commit**

```bash
git add src/components/content/rich-text.tsx src/components/blog \
        "src/app/(public)/blog"
git commit -m "Render the blog index and post pages from Sanity"
```

---

### Task 5: Migrate the About page copy and read it from Sanity

Deliverable: `/about` renders identically to today, from Sanity, with the hardcoded constants deleted.

**Files:**
- Create: `scripts/seed-content.mjs`
- Create: `scripts/seed-content.test.mjs`
- Create: `scripts/migrate-content.mjs`
- Modify: `src/app/(public)/about/page.tsx` (full rewrite)

**Interfaces:**
- Consumes: `RichText` (Task 4), `sanityFetch`, `ABOUT_QUERY`, `TAG_ABOUT`, `AboutContent` (Task 3).
- Produces: `SEED_DOCUMENTS` from `scripts/seed-content.mjs`, consumed by `scripts/migrate-content.mjs` and by the test.
- `src/components/about/faq-accordion.tsx` is NOT modified. Its `FaqItem.answer` is already `ReactNode`, so the About page passes `<RichText …>` elements straight into it.

- [ ] **Step 1: Write the failing fixture test**

The whole point of the migration is that copy is ported, never rewritten. This test is the guard: it pins the exact strings, and it must be written while the originals are still in `src/app/(public)/about/page.tsx` to copy from.

Create `scripts/seed-content.test.mjs`:

```js
import { describe, expect, it } from "vitest";
import { SEED_DOCUMENTS } from "./seed-content.mjs";

const byType = (type) => SEED_DOCUMENTS.filter((doc) => doc._type === type);

// Reads all spans of a rich text array back into one string, so a fixture can
// be compared against the copy it replaced without caring about block shape.
function plain(blocks) {
  return blocks
    .map((block) => block.children.map((child) => child.text).join(""))
    .join("\n");
}

describe("seed content", () => {
  it("carries the About heading and intro verbatim", () => {
    const about = byType("aboutPage");
    expect(about).toHaveLength(1);
    expect(about[0]._id).toBe("aboutPage");
    expect(about[0].heading).toBe(
      "The Genius Platform for Discovering Verified Creatives in Uganda with Ease.",
    );
    expect(plain(about[0].intro)).toBe(
      "We provide independently verified profiles of amazing Ugandan multimedia creators. Kelele Collective acts as a trusted intermediary, opening up our network to recommend the right creators for the job at hand. Proudly Ugandan.",
    );
  });

  it("carries all five FAQ entries in their original order", () => {
    const faqs = byType("faq").sort((a, b) => a.order - b.order);
    expect(faqs).toHaveLength(5);
    expect(faqs.map((f) => f.question)).toEqual([
      "Why does Uganda need a dedicated creators platform?",
      "Is Genius a free service?",
      "How do you verify creators?",
      "How do I get a Genius profile?",
      "Is it hard to get verified?",
    ]);
  });

  it("keeps the /apply link inside the fourth FAQ answer", () => {
    const faq = byType("faq").find((f) => f.order === 3);
    const block = faq.answer[0];
    const link = block.markDefs.find((def) => def._type === "link");
    expect(link.href).toBe("/apply");
    const linked = block.children.find((child) => child.marks.includes(link._key));
    expect(linked.text).toBe("Apply as a Creative");
    expect(plain(faq.answer)).toContain(
      "Apply with your work. We'll review your portfolio",
    );
  });

  it("carries both team members with their initials and roles", () => {
    const team = byType("teamMember").sort((a, b) => a.order - b.order);
    expect(team).toHaveLength(2);
    expect(team[0]).toMatchObject({
      name: "Tobi Fluck",
      initials: "TF",
      role: "Founder and Product Lead. Motion designer based in Kampala.",
    });
    expect(team[1]).toMatchObject({
      name: "Toliva",
      initials: "T",
      role: "Engineering and architecture.",
    });
  });

  it("uses stable ids so re-running the migration cannot duplicate anything", () => {
    const ids = SEED_DOCUMENTS.map((doc) => doc._id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => typeof id === "string" && id.length > 0)).toBe(true);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test`
Expected: FAIL, cannot resolve `./seed-content.mjs`.

- [ ] **Step 3: Create the seed fixtures**

Copy every string from `src/app/(public)/about/page.tsx` exactly, including the trailing space before the link text in FAQ 4.

Create `scripts/seed-content.mjs`:

```js
// The About page copy as it stood before the CMS, ported verbatim. Ids are
// deterministic so `createOrReplace` is idempotent: running the migration
// twice updates the same four-plus documents rather than duplicating them.

const block = (key, text, markDefs = [], children = null) => ({
  _type: "block",
  _key: key,
  style: "normal",
  markDefs,
  children: children ?? [{ _type: "span", _key: `${key}-s1`, text, marks: [] }],
});

const FAQ_4_LINK_KEY = "faq4-link";

export const SEED_DOCUMENTS = [
  {
    _id: "aboutPage",
    _type: "aboutPage",
    heading:
      "The Genius Platform for Discovering Verified Creatives in Uganda with Ease.",
    intro: [
      block(
        "about-intro",
        "We provide independently verified profiles of amazing Ugandan multimedia creators. Kelele Collective acts as a trusted intermediary, opening up our network to recommend the right creators for the job at hand. Proudly Ugandan.",
      ),
    ],
  },
  {
    _id: "faq-why-uganda",
    _type: "faq",
    order: 0,
    question: "Why does Uganda need a dedicated creators platform?",
    answer: [
      block(
        "faq0-b1",
        "Uganda has extraordinary multimedia talent. The problem is finding it. Existing platforms like LinkedIn or Behance weren't built for this market - creators aren't consistently active on them, portfolios are scattered, and there's no reliable way to know who is genuinely professional. East Africa deserves better than a workaround. Genius is built specifically for this context: a single, trusted place where the talent that exists here becomes visible and accessible.",
      ),
    ],
  },
  {
    _id: "faq-free-service",
    _type: "faq",
    order: 1,
    question: "Is Genius a free service?",
    answer: [
      block(
        "faq1-b1",
        "Genius is built and maintained by Kelele Collective - a non-profit on a mission to help Ugandan creatives thrive as professionals. The platform is made possible through volunteers, and partners who believe in that mission. For creatives, listing on Genius will always be free. For clients, searching the directory is free during the pilot phase.",
      ),
    ],
  },
  {
    _id: "faq-verify-creators",
    _type: "faq",
    order: 2,
    question: "How do you verify creators?",
    answer: [
      block(
        "faq2-b1",
        "Every creator on Genius goes through a manual review before their profile goes public. We check that the work is genuinely theirs, that it meets a professional standard, and that their listed skills match what they actually show. It's not automated. A real person looks at every application.",
      ),
    ],
  },
  {
    _id: "faq-get-a-profile",
    _type: "faq",
    order: 3,
    question: "How do I get a Genius profile?",
    answer: [
      block(
        "faq3-b1",
        "",
        [{ _type: "link", _key: FAQ_4_LINK_KEY, href: "/apply" }],
        [
          {
            _type: "span",
            _key: "faq3-b1-s1",
            marks: [],
            text: "Apply with your work. We'll review your portfolio against our verification criteria and come back to you with a decision - or with specific feedback on what to improve. If approved, your profile goes live. If not, you'll know exactly why and what to do next. ",
          },
          {
            _type: "span",
            _key: "faq3-b1-s2",
            marks: [FAQ_4_LINK_KEY],
            text: "Apply as a Creative",
          },
        ],
      ),
    ],
  },
  {
    _id: "faq-hard-to-verify",
    _type: "faq",
    order: 4,
    question: "Is it hard to get verified?",
    answer: [
      block(
        "faq4-b1",
        "Yes - and that's the point. The only way to build something clients can trust is to hold a real standard. We don't verify everyone who applies, and we don't apologise for that. What we do commit to is being fair. Every application gets a proper review. If you're not verified, we strive to give you specific feedback.",
      ),
    ],
  },
  {
    _id: "team-tobi-fluck",
    _type: "teamMember",
    order: 0,
    name: "Tobi Fluck",
    initials: "TF",
    role: "Founder and Product Lead. Motion designer based in Kampala.",
  },
  {
    _id: "team-toliva",
    _type: "teamMember",
    order: 1,
    name: "Toliva",
    initials: "T",
    role: "Engineering and architecture.",
  },
];
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test`
Expected: PASS, 11 tests total.

- [ ] **Step 5: Create the migration script**

Create `scripts/migrate-content.mjs`:

```js
// One-off, idempotent content migration.
//
//   SANITY_WRITE_TOKEN=<editor token> node scripts/migrate-content.mjs --dataset staging
//
// The write token is passed inline on purpose. It is never written into any
// .env file, never a build arg, and never needed by the running app.
import { createClient } from "@sanity/client";
import { SEED_DOCUMENTS } from "./seed-content.mjs";

const args = process.argv.slice(2);
const datasetFlag = args.indexOf("--dataset");
const dataset = datasetFlag === -1 ? null : args[datasetFlag + 1];
const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
const token = process.env.SANITY_WRITE_TOKEN;

if (!dataset) {
  console.error("Missing --dataset. Pass either 'staging' or 'production'.");
  process.exit(1);
}
if (!projectId) {
  console.error("Missing NEXT_PUBLIC_SANITY_PROJECT_ID in the environment.");
  process.exit(1);
}
if (!token) {
  console.error(
    "Missing SANITY_WRITE_TOKEN. Pass an Editor token inline, do not put it in .env.",
  );
  process.exit(1);
}

const client = createClient({
  projectId,
  dataset,
  token,
  apiVersion: "2026-08-01",
  useCdn: false,
});

const tx = SEED_DOCUMENTS.reduce(
  (transaction, doc) => transaction.createOrReplace(doc),
  client.transaction(),
);

// The count is the whole safeguard here: "wrote 8" and "wrote 0" must not look
// the same on the way out.
console.log(`Writing ${SEED_DOCUMENTS.length} documents to ${projectId}/${dataset}`);
for (const doc of SEED_DOCUMENTS) {
  console.log(`  ${doc._type.padEnd(12)} ${doc._id}`);
}

try {
  await tx.commit();
  console.log(`Done. ${SEED_DOCUMENTS.length} documents written to ${dataset}.`);
} catch (error) {
  console.error(`Migration failed against ${dataset}:`, error.message);
  process.exitCode = 1;
}
```

- [ ] **Step 6: Run the migration against staging**

```bash
NEXT_PUBLIC_SANITY_PROJECT_ID=<project id> \
SANITY_WRITE_TOKEN=<editor token> \
node scripts/migrate-content.mjs --dataset staging
```

Expected: `Done. 8 documents written to staging.`

- [ ] **Step 7: Verify the documents landed**

Open `http://localhost:3000/studio`, and confirm:
- About page has the heading and the intro paragraph.
- FAQ shows five entries in the right order.
- The fourth answer shows "Apply as a Creative" rendered as a link, and clicking the annotation shows href `/apply`.
- Team shows Tobi Fluck and Toliva.

- [ ] **Step 8: Rewrite the About page**

Replace the whole of `src/app/(public)/about/page.tsx`:

```tsx
import { FaqAccordion, type FaqItem } from "@/components/about/faq-accordion";
import { RichText } from "@/components/content/rich-text";
import { sanityFetch } from "@/sanity/lib/fetch";
import { ABOUT_QUERY } from "@/sanity/lib/queries";
import { TAG_ABOUT } from "@/sanity/lib/tags";
import type { AboutContent } from "@/types/content";

export default async function AboutPage() {
  const { heading, intro, faqs, team } = await sanityFetch<AboutContent>({
    query: ABOUT_QUERY,
    tags: [TAG_ABOUT],
  });

  // FaqAccordion takes a ReactNode answer, so the rendered rich text is handed
  // straight to it and the accordion itself needs no change.
  const items: FaqItem[] = faqs.map((entry) => ({
    question: entry.question,
    answer: <RichText value={entry.answer} />,
  }));

  return (
    <div className="mx-auto max-w-[720px] px-6 py-16">
      {heading ? (
        <h1 className="font-heading font-bold text-3xl text-kelele-dark leading-tight">
          {heading}
        </h1>
      ) : null}

      <div className="mt-4 text-kelele-gray-mid">
        <RichText value={intro} />
      </div>

      {items.length > 0 ? (
        <>
          <h2 className="mt-12 font-heading font-bold text-2xl text-kelele-dark">
            Frequently asked questions
          </h2>
          <FaqAccordion items={items} />
        </>
      ) : null}

      {team.length > 0 ? (
        <>
          <h2 className="mt-12 font-heading font-bold text-2xl text-kelele-dark">
            Who is behind Genius?
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {team.map((member) => (
              <div
                key={member._id}
                className="flex flex-col items-center text-center bg-white rounded-2xl border border-kelele-gray-border p-6"
              >
                <div className="w-16 h-16 rounded-full bg-kelele-pink text-white flex items-center justify-center font-heading font-bold text-lg">
                  {member.initials}
                </div>
                <div className="mt-3 font-heading font-semibold text-kelele-dark">
                  {member.name}
                </div>
                <div className="mt-1 text-sm text-kelele-gray-mid leading-relaxed">
                  {member.role}
                </div>
              </div>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
```

`INTRO_PARAGRAPH`, `FAQ_ITEMS` and `TEAM` are gone with this rewrite. Two copies of the FAQ that can drift is worse than either alone.

- [ ] **Step 9: Confirm no hardcoded copy survives anywhere**

```bash
grep -rn "INTRO_PARAGRAPH\|FAQ_ITEMS\|Proudly Ugandan\|Apply as a Creative" src/ || echo "no hardcoded About copy left in src/"
```

Expected: only the `no hardcoded About copy left in src/` line. If any file still carries one of those strings, that surface still renders the old copy.

- [ ] **Step 10: Build and compare the rendered page**

```bash
npm test && npm run build && npm run dev
```

Open `http://localhost:3000/about` and check against the pre-migration page:
1. Headline, intro paragraph, five FAQ questions, two team cards.
2. Expand "How do I get a Genius profile?" and click "Apply as a Creative". It must navigate to `/apply`.
3. Font sizes and colours inside the accordion panel match the other answers. The renderer inherits size and colour from the panel, so a mismatch here means the wrapper classes were changed.

- [ ] **Step 11: Commit**

```bash
git add scripts/seed-content.mjs scripts/seed-content.test.mjs \
        scripts/migrate-content.mjs "src/app/(public)/about/page.tsx"
git commit -m "Move About page copy into Sanity and render it from there"
```

---

### Task 6: Publish webhook revalidation

Deliverable: `/api/revalidate` accepts a correctly signed Sanity webhook and invalidates the right cache tags; it rejects everything else loudly. End-to-end proof lands in Task 8, against a real webhook.

**Files:**
- Create: `src/app/api/revalidate/route.ts`
- Create: `src/app/api/health/route.ts`
- Modify: `.github/workflows/deploy-staging.yml`
- Modify: `.github/workflows/deploy-production.yml`

**Interfaces:**
- Consumes: `tagsForType`, `TAG_POSTS`, `TAG_ABOUT` (Task 3), `parseBody` from `next-sanity/webhook`.
- Produces: `GET /api/health` returning `{ ok, firebaseProjectId, sanityDataset }`, asserted by both deploy workflows.

- [ ] **Step 1: Create the revalidate route**

Create `src/app/api/revalidate/route.ts`:

```ts
import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { parseBody } from "next-sanity/webhook";
import { tagsForType } from "@/sanity/lib/tags";

// Sanity calls this on every publish. If it stops working the site keeps
// serving stale content while the studio shows the change as published, so
// every branch below logs. `docker logs <container>` is the only place the
// operator can see which one was taken.
export async function POST(req: NextRequest) {
  const secret = process.env.SANITY_REVALIDATE_SECRET;
  if (!secret) {
    console.error("[revalidate] SANITY_REVALIDATE_SECRET is not set, refusing the webhook");
    return new NextResponse("Revalidation is not configured", { status: 500 });
  }

  const { body, isValidSignature } = await parseBody<{ _type?: string }>(req, secret);

  if (!isValidSignature) {
    console.error("[revalidate] rejected a request with an invalid signature");
    return new NextResponse("Invalid signature", { status: 401 });
  }

  if (!body?._type) {
    console.error("[revalidate] webhook body carried no _type");
    return new NextResponse("Bad request", { status: 400 });
  }

  const tags = tagsForType(body._type);

  if (tags.length === 0) {
    // 200 on purpose: retrying will not help, and a failing webhook in the
    // Sanity console would hide the real cause. The log is the signal.
    console.error(
      `[revalidate] no cache tag is mapped for document type "${body._type}", nothing was revalidated`,
    );
    return NextResponse.json({ revalidated: false, type: body._type, tags: [] });
  }

  for (const tag of tags) {
    revalidateTag(tag);
  }

  console.log(`[revalidate] ${body._type} invalidated ${tags.join(", ")}`);
  return NextResponse.json({ revalidated: true, type: body._type, tags });
}
```

- [ ] **Step 2: Create the health route**

Create `src/app/api/health/route.ts`:

```ts
import { NextResponse } from "next/server";
import { dataset } from "@/sanity/env";

// Both values are already inlined in the client bundle, so this exposes
// nothing new. It exists so a deploy can assert which environment it just
// built rather than inferring it, the same way the bundle grep does for
// Firebase. Pointing an environment at the wrong dataset is silent otherwise.
export async function GET() {
  return NextResponse.json({
    ok: true,
    firebaseProjectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    sanityDataset: dataset,
  });
}
```

- [ ] **Step 3: Assert the dataset in the staging workflow**

Append to `.github/workflows/deploy-staging.yml`:

```yaml
      # A staging build wired to the production dataset would let a staging edit
      # change live content. The dataset is inlined at build time, so the
      # running container is the only place it can be confirmed.
      - name: Verify staging reads the staging dataset
        run: |
          found=$(ssh -i ~/.ssh/deploy_key -o IdentitiesOnly=yes root@${{ secrets.DEPLOY_HOST }} \
            'curl -s http://127.0.0.1:8035/api/health')
          echo "health: $found"
          echo "$found" | grep -q '"sanityDataset":"staging"'
```

- [ ] **Step 4: Assert the dataset in the production workflow**

Append to `.github/workflows/deploy-production.yml`:

```yaml
      # Production reading the staging dataset would put unreviewed staging
      # copy in front of live users.
      - name: Verify production reads the production dataset
        run: |
          found=$(ssh -i ~/.ssh/deploy_key -o IdentitiesOnly=yes root@${{ secrets.DEPLOY_HOST }} \
            'curl -s http://127.0.0.1:8032/api/health')
          echo "health: $found"
          echo "$found" | grep -q '"sanityDataset":"production"'
```

- [ ] **Step 5: Verify the rejection paths locally**

```bash
npm run build && npm run dev
```

In a second shell:

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:3000/api/revalidate \
  -H 'content-type: application/json' -d '{"_type":"post"}'
```

Expected: `401`. An unsigned request must never revalidate anything. Confirm the dev server prints `[revalidate] rejected a request with an invalid signature`.

```bash
curl -s http://localhost:3000/api/health
```

Expected: `{"ok":true,"firebaseProjectId":"kelele-genius-staging","sanityDataset":"staging"}`.

- [ ] **Step 6: Commit**

```bash
git add src/app/api/revalidate src/app/api/health .github/workflows
git commit -m "Add publish webhook revalidation and a dataset health check"
```

---

### Task 7: Draft mode and preview

Deliverable: an editor opens the Presentation tab in the studio, sees an unpublished post rendered on the site, and that post is absent from the public `/blog`.

**Files:**
- Create: `src/app/api/draft-mode/enable/route.ts`
- Create: `src/app/api/draft-mode/disable/route.ts`
- Create: `src/components/content/draft-mode-banner.tsx`
- Modify: `src/app/(public)/layout.tsx`
- Modify: `sanity.config.ts`

**Interfaces:**
- Consumes: `client` and `getReadToken` (Tasks 1 and 3), `defineEnableDraftMode` from `next-sanity/draft-mode`.
- Produces: `GET /api/draft-mode/enable` (called by the Presentation tool) and `GET /api/draft-mode/disable?redirect=<path>`.

Note on scope: the Visual Editing overlay (`@sanity/visual-editing`, click-to-edit on the preview) is deliberately not wired up. It requires stega-encoded fetches, and stega strings leaking onto public pages is a real risk for a small UX gain. The Presentation preview pane works without it.

- [ ] **Step 1: Create the enable route**

Create `src/app/api/draft-mode/enable/route.ts`:

```ts
import { defineEnableDraftMode } from "next-sanity/draft-mode";
import { getReadToken } from "@/sanity/env";
import { client } from "@/sanity/lib/client";

// Built lazily so the token is read at request time. Building it at module
// scope would capture whatever the environment held when the module first
// loaded, which is not where a runtime secret should be pinned.
let handler: { GET: (request: Request) => Promise<Response> } | null = null;

function getHandler(token: string) {
  if (!handler) {
    handler = defineEnableDraftMode({ client: client.withConfig({ token }) });
  }
  return handler;
}

export async function GET(request: Request) {
  const token = getReadToken();
  if (!token) {
    console.error("[draft-mode] SANITY_API_READ_TOKEN is not set, preview cannot be enabled");
    return new Response("Preview is not configured", { status: 500 });
  }
  return getHandler(token).GET(request);
}
```

- [ ] **Step 2: Create the disable route**

Create `src/app/api/draft-mode/disable/route.ts`:

```ts
import { draftMode } from "next/headers";
import { redirect } from "next/navigation";

export async function GET(request: Request) {
  const draft = await draftMode();
  draft.disable();

  const requested = new URL(request.url).searchParams.get("redirect");
  // Only same-site paths. A bare "//evil.example" is a protocol-relative URL
  // and would be an open redirect, so it is rejected along with everything
  // that is not a plain path.
  const target =
    requested && requested.startsWith("/") && !requested.startsWith("//") ? requested : "/";

  redirect(target);
}
```

- [ ] **Step 3: Create the banner**

Create `src/components/content/draft-mode-banner.tsx`:

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Without this, an editor who enabled preview has no indication that what they
// are reading is not what visitors see, and no way to get back out.
export function DraftModeBanner() {
  const pathname = usePathname();

  return (
    <div className="flex items-center justify-center gap-3 bg-kelele-dark px-4 py-2 text-center text-sm text-white">
      <span>You are viewing draft content, not the published site.</span>
      <Link
        href={`/api/draft-mode/disable?redirect=${encodeURIComponent(pathname)}`}
        className="font-semibold underline"
        prefetch={false}
      >
        Exit preview
      </Link>
    </div>
  );
}
```

- [ ] **Step 4: Show the banner in the public layout**

Replace `src/app/(public)/layout.tsx`:

```tsx
import { draftMode } from "next/headers";
import { AppShell } from "@/components/app-shell/app-shell";
import { DraftModeBanner } from "@/components/content/draft-mode-banner";

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // draftMode() only makes a request dynamic when the draft cookie is present,
  // so this does not force every public page to render per request.
  const { isEnabled } = await draftMode();

  return (
    <AppShell>
      {isEnabled ? <DraftModeBanner /> : null}
      {children}
    </AppShell>
  );
}
```

- [ ] **Step 5: Add the Presentation tool to the studio config**

In `sanity.config.ts`, add the imports:

```ts
import { defineDocuments, presentationTool } from "sanity/presentation";
```

and extend `plugins`:

```ts
  plugins: [
    structureTool({ structure }),
    presentationTool({
      previewUrl: {
        previewMode: { enable: "/api/draft-mode/enable" },
      },
      resolve: {
        // Opens the right page in the preview pane when an editor is editing a
        // post or the About page, instead of always landing on the home page.
        mainDocuments: defineDocuments([
          { route: "/blog/:slug", filter: `_type == "post" && slug.current == $slug` },
          { route: "/about", filter: `_type == "aboutPage"` },
        ]),
      },
    }),
  ],
```

The preview URL origin defaults to the studio's own origin, which is correct here because the studio is a route in this same app.

- [ ] **Step 6: Build and verify the preview flow**

```bash
npm run build && npm run dev
```

1. In `/studio`, create a post and leave it as a draft (do not publish).
2. Open the Presentation tab. The site loads in the preview pane and the draft post is visible at its slug.
3. In a normal tab, open `/blog`. The draft post must NOT be listed.
4. In the preview, confirm the dark "You are viewing draft content" banner is showing.
5. Click "Exit preview". You land back on the same path, the banner is gone, and the draft post is gone from `/blog`.

Step 3 is the one that matters. If the draft appears on the public index, the `published` perspective is not in force and unreleased content is live.

- [ ] **Step 7: Commit**

```bash
git add src/app/api/draft-mode src/components/content/draft-mode-banner.tsx \
        "src/app/(public)/layout.tsx" sanity.config.ts
git commit -m "Add draft mode preview through the Sanity Presentation tool"
```

---

### Task 8: Deploy to staging, wire the webhook, verify end to end

Deliverable: every item in the spec's Verification section passes on `genius-staging.fikia.app`.

**Files:**
- Modify (on the server): `/etc/nginx/sites-available/genius-staging.fikia.app`
- Modify: `README.md`

**Interfaces:**
- Consumes: everything from Tasks 1 through 7.
- Produces: the editor runbook in `README.md`, and a proven webhook configuration to copy for production in Task 9.

- [ ] **Step 1: Push and watch the staging deploy**

```bash
git push origin develop
gh run watch
```

The build now compiles the studio, so it takes noticeably longer than before. The host has about 15 GB available and no swap; if the build is OOM-killed, that is the cause. Check with `ssh root@62.169.31.146 'free -g'` before assuming a code fault.

- [ ] **Step 2: Exempt the webhook path from basic auth**

Sanity's webhook has no browser and no credentials, so the basic auth wall in front of staging turns every publish into a 401. The route authenticates itself with the shared secret signature, so removing the password wall from that one path costs nothing.

Add this block to `/etc/nginx/sites-available/genius-staging.fikia.app`, directly after the existing `location ^~ /.well-known/acme-challenge/` block:

```nginx
    # Sanity's publish webhook cannot present basic auth credentials. The route
    # verifies the webhook signature itself, so this path is not unguarded.
    location = /api/revalidate {
        auth_basic off;

        proxy_pass http://127.0.0.1:8035;
        proxy_http_version 1.1;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
```

Then, reload and never restart:

```bash
ssh root@62.169.31.146 'nginx -t && nginx -s reload'
```

- [ ] **Step 3: Confirm the wall is still up everywhere else**

```bash
curl -s -o /dev/null -w "root: %{http_code}\n" https://genius-staging.fikia.app/
curl -s -o /dev/null -w "studio: %{http_code}\n" https://genius-staging.fikia.app/studio
curl -s -o /dev/null -w "revalidate: %{http_code}\n" -X POST \
  -H 'content-type: application/json' -d '{"_type":"post"}' \
  https://genius-staging.fikia.app/api/revalidate
```

Expected: `root: 401`, `studio: 401`, `revalidate: 401`. The last 401 comes from the route's own signature check, not from nginx: confirm that by reading the container log.

```bash
ssh root@62.169.31.146 'docker logs --tail 20 kelele-web-next-staging' | grep revalidate
```

Expected: `[revalidate] rejected a request with an invalid signature`. If that line is absent, nginx is still rejecting the request and the webhook will never arrive.

- [ ] **Step 4: Migrate the About copy into the staging dataset**

Already done in Task 5. Confirm rather than repeat:

```bash
curl -s -u kelele:<staging password> https://genius-staging.fikia.app/about | grep -c "Proudly Ugandan"
```

Expected: `1`.

- [ ] **Step 5: Create the staging webhook**

At `https://www.sanity.io/manage`, under the project, API -> Webhooks -> Create webhook:

- Name: `genius staging revalidate`
- URL: `https://genius-staging.fikia.app/api/revalidate`
- Dataset: `staging`
- Trigger on: Create, Update, Delete
- Filter: `_type in ["post", "aboutPage", "faq", "teamMember"]`
- Projection: leave empty
- HTTP method: POST
- API version: `v2021-03-25`
- Secret: the `SANITY_REVALIDATE_SECRET` value from the prerequisites

The dataset field is load bearing. A webhook left on `production` would fire production's content changes at the staging site.

- [ ] **Step 6: Prove the webhook works end to end**

This is the verification the spec calls load bearing. Do not skip it or infer it from a 200.

1. In `https://genius-staging.fikia.app/studio`, edit a published post's title.
2. Publish.
3. Within a few seconds, reload `https://genius-staging.fikia.app/blog`. The new title must be there without any deploy.
4. Confirm the log recorded it:

```bash
ssh root@62.169.31.146 'docker logs --tail 30 kelele-web-next-staging' | grep '\[revalidate\]'
```

Expected: `[revalidate] post invalidated sanity:posts`.

5. Repeat with an FAQ answer and confirm `[revalidate] faq invalidated sanity:about` and the change on `/about`.

- [ ] **Step 7: Work through the spec's verification list on staging**

Each of these is from `docs/superpowers/specs/2026-08-04-cms-design.md`. Record the result of each, including anything that fails.

- [ ] An editor with only a Sanity login publishes a blog post and it appears live with no deploy and no developer.
- [ ] Editing the About intro in Sanity changes the live About page.
- [ ] The FAQ renders all five entries and the `/apply` link in the fourth answer works.
- [ ] A draft post is visible in the Presentation preview and absent from the public `/blog`.
- [ ] `/api/health` reports `"sanityDataset":"staging"`.
- [ ] `/studio` is reachable with `NEXT_PUBLIC_COMING_SOON=true` and does not redirect to `/coming-soon`. Set it in the staging `.env`, redeploy, check, then set it back and redeploy.
- [ ] `/terms` and `/privacy` still render from code, unchanged.

- [ ] **Step 8: Invite the real editors**

At `https://www.sanity.io/manage`, Project -> Members -> Invite. Every editor is an Administrator, because the free plan has only Administrator and Viewer and Viewer cannot edit. That is Decision 2 in the spec, accepted knowingly: an editor can also change schemas and invite users.

- [ ] **Step 9: Write the editor runbook into the README**

Add a `## Content (CMS)` section to `README.md` covering:
- The studio lives at `/studio` on each environment. Staging first, production after.
- Editors log in with their own Sanity account, unrelated to Firebase and unrelated to the staging basic auth password.
- Publishing updates the live site within seconds. No deploy.
- Which dataset each environment reads (the table already in the README gains a `Sanity dataset` column).
- Legal pages (`/terms`, `/privacy`) are in code on purpose and are changed by a developer.
- If a published change does not appear: check `docker logs <container> | grep '\[revalidate\]'` first. An hourly backstop means it will appear within an hour regardless, which is exactly why a broken webhook is easy to miss.
- The one-off migration command, for reference.

- [ ] **Step 10: Commit and push the docs**

```bash
git add README.md
git commit -m "Document the CMS, the studio and the editor workflow"
git push origin develop
```

---

### Task 9: Promote to production

Deliverable: the CMS is live on `genius.kelelecollective.org` with its own dataset and its own webhook.

**Files:**
- Modify: `AGENTS.md`

**Interfaces:**
- Consumes: everything, proven on staging in Task 8.

- [ ] **Step 1: Migrate the About copy into the production dataset**

Do this BEFORE the deploy. If production ships first, `/about` renders empty for however long the migration takes, and the About page is currently live content.

```bash
NEXT_PUBLIC_SANITY_PROJECT_ID=<project id> \
SANITY_WRITE_TOKEN=<editor token> \
node scripts/migrate-content.mjs --dataset production
```

Expected: `Done. 8 documents written to production.`

- [ ] **Step 2: Verify the production dataset contents**

```bash
npx sanity@latest documents query '*[_type in ["aboutPage","faq","teamMember"]] | order(_type asc) { _id, _type }' --dataset production
```

Expected: 8 documents, one `aboutPage`, five `faq`, two `teamMember`. If the command name differs in this CLI version, check the studio for the `production` dataset instead. Do not deploy on an assumption about what is in there.

- [ ] **Step 3: Merge to main and watch the deploy**

```bash
git checkout main
git merge develop
git push origin main
gh run watch
```

The production workflow's new health assertion fails the deploy if production came up on the staging dataset.

- [ ] **Step 4: Create the production webhook**

Same as Task 8 Step 5, with:
- Name: `genius production revalidate`
- URL: `https://genius.kelelecollective.org/api/revalidate`
- Dataset: `production`
- Same filter, method, API version and secret.

Production has no basic auth, so no nginx change is needed here.

- [ ] **Step 5: Verify production end to end**

- [ ] `https://genius.kelelecollective.org/about` renders the migrated copy, and the `/apply` link in the fourth FAQ answer works.
- [ ] `https://genius.kelelecollective.org/blog` renders (empty state is correct if no production posts exist yet).
- [ ] `https://genius.kelelecollective.org/api/health` reports `"sanityDataset":"production"`.
- [ ] `https://genius.kelelecollective.org/studio` loads and prompts for a Sanity login.
- [ ] Publish a trivial change in the production studio and confirm it appears live, then confirm the log line:

```bash
ssh root@62.169.31.146 'docker logs --tail 30 kelele-web-next' | grep '\[revalidate\]'
```

- [ ] `https://genius.kelelecollective.org/terms` and `/privacy` are unchanged.
- [ ] Confirm a staging edit does NOT change production. Edit the About intro on staging, publish, reload production's About page, and confirm it is untouched. This is the dataset isolation the spec asks for and the only way to prove it is to try.

- [ ] **Step 6: Record the environment facts in AGENTS.md**

Add to the Environments section:
- Sanity project id, and which dataset each environment reads.
- The studio is at `/studio` and must stay excluded from the `src/proxy.ts` matcher.
- `/api/revalidate` is exempt from basic auth in the staging nginx vhost on purpose.
- The publish webhook is configured per dataset in the Sanity console and is not in git. If content stops updating, that is the first place to look.

- [ ] **Step 7: Commit**

```bash
git add AGENTS.md
git commit -m "Record CMS environment facts"
git push origin main
```

- [ ] **Step 8: Report the untested remainder**

State plainly what this work did NOT exercise, so nobody reads a green deploy as broad validation:
- Image upload from the studio into Sanity's asset store at production scale.
- Editor invitation flow from the invitee's side.
- Behaviour when the free plan's document or request quota is reached.
- Whether the studio renders correctly on a phone, which is where some editors will try it.
- The `/admin`, `/dashboard`, `/apply` and waitlist paths, which this feature does not touch but which share the proxy that Task 2 modified.

---

## Self-review

**Spec coverage.** Every section of `docs/superpowers/specs/2026-08-04-cms-design.md` maps to a task. Problem and Goals: Tasks 4, 5, 6. Decision 1 (Sanity, studio at `/studio`): Task 2. Decision 2 (free plan): Task 8 Step 8 invites editors as Administrators, and the public dataset is what makes Task 7's draft preview reachable. Decision 3 (legal in code): verified in Tasks 8 and 9, no code touches `src/components/content/legal-page.tsx`. Decision 4 (two datasets): Task 1 Step 11 and the health assertions in Task 6. All four content models: Task 2. Studio architecture and the `src/proxy.ts` exclusion: Task 2 Steps 8, 9, 12. Reading content: Task 3. Revalidation: Task 6, proven in Task 8 Step 6. Environment variables: Task 1. Migration: Task 5. Every one of the spec's seven verification bullets appears as a checkbox in Task 8 Step 7 and again on production in Task 9 Step 5. All four spec risks are carried forward: public drafts and administrator-only editors are stated in Task 8 Step 8, webhook fragility drives Task 6's logging and Task 8 Step 6, and dataset exhaustion is noted in Task 1 Step 11.

**Placeholder scan.** No TBD, no "implement later", no "similar to Task N", no "add error handling" without the code. Every code step carries the code. The three `<project id>` / `<viewer token>` / `<editor token>` markers are values only the user can supply, and Task 1 Step 1 collects them explicitly.

**Type consistency.** `sanityFetch<T>({ query, params, tags })` is defined in Task 3 Step 9 and called with that exact shape in Tasks 4 and 5. `tagsForType`, `TAG_POSTS`, `TAG_ABOUT` are defined in Task 3 Step 3 and used unchanged in Task 6. `urlForImage` is defined in Task 3 Step 6 and used in Task 4 Steps 1, 2 and 4. `RichText` is defined in Task 4 Step 1 and reused in Task 5 Step 8. `getReadToken()` is defined in Task 1 Step 7 and called in Task 3 Step 9 and Task 7 Step 1. `AboutContent` fields (`heading`, `intro`, `faqs`, `team`) match `ABOUT_QUERY`'s projection exactly. Schema field names (`slug`, `excerpt`, `coverImage`, `body`, `publishedAt`, `authorName`, `heading`, `intro`, `question`, `answer`, `order`, `name`, `initials`, `role`) are identical across Task 2's schemas, Task 3's queries and types, Task 4's components and Task 5's seed fixtures.
