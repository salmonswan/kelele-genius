# What the production move was tested against

Written 2026-09-28, covering Tasks 10 to 14 of
`docs/superpowers/plans/2026-09-25-azure-migration.md`.

Production infrastructure now exists on Azure and the production website and
CMS run there on their own Azure addresses. Nothing a real person can reach has
changed: `genius.kelelecollective.org` still points at Contabo, still runs the
old code, and still reads the old CMS.

## Covered

The two environments cannot reach each other. Production is `10.30.0.0/16` and
staging is `10.31.0.0/16`, in separate resource groups, with no peering between
them, and both databases refuse connections from the internet.

The production vault holds nine secrets. Only their names and lengths were
printed, never a value. Both Firebase key files on the laptop are now readable
only by their owner; the production one was readable by every account on the
machine before this.

The CMS content came across whole. Rather than reading the legal pages in a
browser, every row was compared against Contabo: one about heading, five FAQ
entries, two team members, all identical, and both published legal documents
match byte for byte by hash and by length. Nothing in the production CMS was
edited.

The website knows which environment it is. `/api/health` reports
`kelele-genius` and the production CMS address. The browser bundle carries
`kelele-genius` and contains no staging project id.

The key vault references resolved. `/api/invites/check` answers 400 with
`unknown` rather than 500, which is what a missing Firebase key would give.

The deploy identity can update both container apps and nothing wider. Its four
role assignments are scoped to the registry and to one container app each.
Nothing is scoped to a resource group or to the subscription.

The invite allow list was tested both ways, one layer below the admin screen:
the real `isEmailAllowed` run against the value the deployed app is actually
holding. Six cases pass, including that an unset list refuses even an allowed
address. No mail was sent and no invite was written. Production holds zero
invite documents.

Every content page answers and shows real content. `/about`, `/blog`, `/terms`
and `/privacy` all return 200, the about heading and all five FAQ questions
appear on the page exactly as the CMS holds them, and the terms page carries
its real title rather than the unavailable message.

Two older migrations have nothing left to do on production, checked in report
mode. The script's own guard was tested first by pointing it at the staging key
with the production project name, and it refused.

Production already carries the composite index the public directory query
needs, so that query will not break at the cutover.

## Not covered

The production Firestore rules were never deployed. The command was refused as
a protected scope change, so it is still waiting for a person to run. Anything
that depends on it is therefore untested, which includes an application being
submitted at all.

Anything needing a signed-in browser: the application wizard end to end, Submit
with a failed picture, the admin screens, the reviewer screens, and two
reviewers scoring one application.

Whether a test invite email arrives in the inbox rather than in spam. Only the
allow list was tested, not delivery.

Whether a publish reaches the page on the Azure address. The check was started
and stopped when the password store's key timed out, before anything was
changed. The production CMS content was confirmed untouched afterwards.

The invite rate limit, both halves. It needs Front Door's domain validated,
which needs one TXT record at Hoststar that only the account holder can add.

Nothing was tested on a phone, and nothing with accessibility tools.

## Defects found

`kv-genius-prod` is taken by a stranger. Key vault names are unique across the
whole of Azure, not just one subscription, so the plan was never entitled to
that name. Production's vault is `kv-genius-prod-fikia`. The plan also claimed
that changing one parameter file was enough and nothing else needed to know,
and that was false: six scripts built the name out of the environment instead.
They now ask one helper, so the claim is true. Fixed in `192718c`.

Production's CMS holds no uploaded files at all. The one file on disk is
Directus's own health check file, and the files table is empty. The plan's step
that opens every migrated file therefore passes without opening anything, which
is not evidence of anything.

The production publish webhook points at `genius.kelelecollective.org`, which
is still the old app. It becomes correct on its own when the name moves at the
cutover. It was left alone.

## Three places the plan is wrong

The plan expects the database address to contain `.private.`. The real value
does not, and staging reads the same way, so the expectation is wrong rather
than the build.

The plan checks which Firebase project the bundle carries by searching the home
page HTML. That value never appears there; it lives in a JavaScript chunk. The
check as written finds nothing and passes silently. It was done against the
chunks instead.

The plan expects three role assignments on the deploy identity. There are four,
because `7588e76` added a custom role that lets it start a build without
letting it delete images.
