# The Directus content model

## The script is the source of truth, not this snapshot

`scripts/cms-schema.mjs` builds the whole model through the Directus REST API.
It creates the five collections and their fields, the public read policy, the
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

**`snapshot.yaml` is a record, not the source of truth.**
`scripts/cms-schema.mjs` is the source of truth, and that includes the preview
addresses. The snapshot is taken from staging with
`npx directus schema snapshot`. It is here so a change to the model shows up in
a diff, so the shape of the database is readable without signing in, and so
`schema apply --dry-run` can answer whether the two instances still agree.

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

**Applying it sets a broken preview address.** The preview addresses in the
committed file are redacted, so an apply writes
`?key=REDACTED-run-cms-schema.mjs` onto every collection and the preview pane
stops working. The file is also taken from staging, so it carries the staging
site address whichever instance you apply it to. Anyone restoring a model from
the snapshot runs `scripts/cms-schema.mjs` afterwards, which sets the real
address and the right site for that instance.

## The drift check, and the difference you should expect

The snapshot is what answers "do staging and production still have the same
model". Copy the file into the instance you are checking and dry run it:

```bash
rsync -az deploy/cms/schema/snapshot.yaml root@62.169.31.146:/root/kelele_cms/snapshot-check.yaml
ssh newvps 'docker cp /root/kelele_cms/snapshot-check.yaml kelele-cms-directus-prod:/tmp/snapshot-check.yaml
docker exec kelele-cms-directus-prod npx directus schema apply --dry-run /tmp/snapshot-check.yaml
docker exec kelele-cms-directus-prod rm /tmp/snapshot-check.yaml
rm /root/kelele_cms/snapshot-check.yaml'
```

**The committed snapshot predates `legal_documents`.** That collection was
added through the API while ssh to the host was failing, and
`scripts/cms-snapshot.sh` needs ssh. Until the snapshot is refreshed, the check
below also reports the whole `legal_documents` collection as missing. That is
the stale file, not drift. Refresh it the next time ssh works.

**It will always report four differences, and they are not drift.** This is what
it printed against production, and it is the clean result:

```
Collections:
  - Update about_page
    - Set preview_url to https://genius-staging.fikia.app/api/preview/enable?key=REDACTED-run-cms-schema.mjs&redirect=/about
  - Update faq_entries
    - Set preview_url to https://genius-staging.fikia.app/api/preview/enable?key=REDACTED-run-cms-schema.mjs&redirect=/about
  - Update posts
    - Set preview_url to https://genius-staging.fikia.app/api/preview/enable?key=REDACTED-run-cms-schema.mjs&redirect=/blog/{{slug}}
  - Update team_members
    - Set preview_url to https://genius-staging.fikia.app/api/preview/enable?key=REDACTED-run-cms-schema.mjs&redirect=/about
```

Four `preview_url` lines and nothing else. The redacted value cannot match what
is really on either instance, and the site address in the file is staging's, so
those four lines will differ for ever. Anything beyond those four lines is real
drift and worth reading.

## Refreshing the snapshot, and the secret it carries

Refresh it after any change to the model, with:

```bash
scripts/cms-snapshot.sh
```

**Every export carries four live secrets, and the script redacts them.** Each
collection's `preview_url` ends in `?key=<preview secret>`, and `snapshot.yaml`
is committed. So the script fetches the export to a temporary path, replaces the
value of every secret-bearing query parameter with a fixed placeholder, and only
then moves it into place. It prints how many it redacted, because a run that
redacted zero means the export came back without the preview addresses, which is
a wrong export rather than a clean one.

An earlier version refused the export outright instead. That was right while the
alternative was committing a secret, but once every collection had a preview
address the refusal became permanent, and a snapshot that can never be refreshed
stops answering the drift question above. Redacting keeps the record and keeps
the secret out.

The guard is still there and it now guards the redaction. After redacting, the
script asserts that no secret-bearing parameter survived with a real value, and
refuses if one did, so a field added later carrying a credential in a shape the
pattern does not know stops the export rather than riding through it. It reports
counts and line numbers, never the lines themselves.

Check by hand before committing an export made any other way:

```bash
grep -n 'key=' deploy/cms/schema/snapshot.yaml | grep -v 'key=REDACTED'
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
