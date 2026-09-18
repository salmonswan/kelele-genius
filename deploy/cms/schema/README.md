# The Directus content model

## The script is the source of truth, not this snapshot

`scripts/cms-schema.mjs` builds the whole model through the Directus REST API.
It creates the four collections and their fields, the public read policy, the
`Content editor` role, the `Site preview` user, the preview address each
collection shows in its split pane, and the `Revalidate the site`
flow that calls the site when content changes. It is safe to run again: it
creates what is missing, corrects a field whose required flag or default has
drifted, and reports zero creations on a second run.

Run it once against staging and once against production. That is what keeps the
two the same. Building a permission model by hand in the Data Studio twice is
exactly how two environments drift, and the editor role's limits are the reason
this migration exists.

```bash
CMS_URL=http://127.0.0.1:8057 \
CMS_ADMIN_EMAIL=ewutung@gmail.com \
CMS_ADMIN_PASSWORD="$(pass show fikia/kelele-cms/admin-password-staging)" \
CMS_SITE_URL=https://genius-staging.fikia.app \
CMS_REVALIDATE_SECRET="$(pass show fikia/kelele-cms/revalidate-secret-staging)" \
CMS_PREVIEW_SECRET="$(pass show fikia/kelele-cms/preview-secret-staging)" \
node scripts/cms-schema.mjs --tokens-dir /some/private/dir
```

For production use port 8055, the production password, the two production
secrets, and `CMS_SITE_URL=https://genius.kelelecollective.org`.

Both instances listen on loopback on the shared host, so reach them through an
ssh tunnel rather than over the public address:

```bash
ssh -f -N -L 127.0.0.1:18057:127.0.0.1:8057 -L 127.0.0.1:18055:127.0.0.1:8055 newvps
```

Staging is port 8057 and production is port 8055.

The password goes in through the environment and never through an argument,
because arguments are visible to every process on the host through `ps`. Any
static token the script mints is written into `--tokens-dir` with mode 600 and
is never printed. A user that already has a token keeps it.

## What the snapshot is

`snapshot.yaml` is a record of the result, taken from staging with
`npx directus schema snapshot`. It is here so a change to the model shows up in
a diff and so the shape of the database is readable without signing in.

It is not the way the model gets built, for one reason that matters: a snapshot
carries collections, fields and relations, and carries no policies, no roles, no
permissions, no users and no flows. Those are data, not schema. A refreshed
export after this flow was created came back byte for byte identical, which is
the proof. Applying a snapshot to a
fresh instance would give you the tables and leave the public unable to read a
single one of them.

Applying it by hand, if you ever need to:

```bash
npx directus schema apply --yes snapshot.yaml
```

`--dry-run` in place of `--yes` prints the difference instead of writing it, and
is the quickest way to check that two instances agree.

## Refreshing the snapshot, and the secret it can carry

Refresh it after any change to the model, with:

```bash
scripts/cms-snapshot.sh
```

**A re-export carries a live secret into the repository, and it will refuse.**
Each collection has a `preview_url`, and every one of the four now holds a
preview address ending in `?key=<preview secret>`. So an export written into
`snapshot.yaml`, which is a committed file, would commit the secret.

That is why the refresh goes through the script rather than by hand. It fetches
the new file to a temporary path, then refuses to install it if `key=` appears
anywhere in it. It reports how many lines matched and where, never the lines
themselves, and leaves the committed snapshot untouched.

This refusal is now the normal outcome, not an exception. `scripts/cms-schema.mjs`
is the source of truth for the model; change it there and leave the committed
snapshot as it stands.

Check by hand before committing an export made any other way:

```bash
grep -n 'key=' deploy/cms/schema/snapshot.yaml
```

Nothing printed means the file is safe to commit.

The script removes the temporary copies at both ends, so a schema file does not
sit in an uploads volume the public can read.

## The About page has no draft state

`about_page` has no `status` field and it is not an oversight.

It is a singleton, so it holds one row. A draft status on one row would not hide
an unpublished edit; it would blank the live About page while the edit was being
written. So an edit to the About copy is live the moment the editor saves it.
This differs from Sanity, where the same copy had a draft.

The site encodes this too. `COLLECTIONS_WITHOUT_STATUS` in `src/cms/fetch.ts`
keeps the published filter off `about_page`, because applying it to a collection
with no `status` column makes Directus answer with an error rather than a page.
Adding a status field here to make the four collections look alike would break
both halves.

The other three collections do have `status`, with `draft` as the default. The
public policy filters them to `status` equals `published`, and that filter is the
enforcement. The site asks for published items in its own query as well, but
that is convenience rather than the guard.

## Primary keys are UUIDs

Every collection has a UUID primary key rather than the auto-incremented integer
Directus reaches for by default. Two reasons.

`src/types/content.ts` declares `id` as a string. An integer key would arrive as
a number at runtime while the type check stayed green, and would sit there
quietly until the first string comparison.

Ids also appear in preview addresses, where a sequential number announces how
many items exist and invites walking the set.

## An empty About page reads as an empty object

With no row in the singleton, `GET /items/about_page` answers
`{"data":{"id":null}}`. Not `null`, and not an object whose other fields are
`null`. Anything reading `heading` or `intro` gets `undefined`, so it has to
cope with a missing field rather than a null one.
