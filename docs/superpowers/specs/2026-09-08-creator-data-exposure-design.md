# Creator Data Exposure Design

Date: 2026-09-08
Status: approved, pending implementation plan

## Problem

Every creator record in production is readable by anyone, and private fields
reach public pages. Three exposure paths, all confirmed live on
`genius.kelelecollective.org` on 2026-09-08:

1. **Firestore is world-readable.** `firestore.rules` has `allow read: if true`
   on `/creators/{id}`. An unauthenticated GET against the Firestore REST API
   returns all 11 records: 8 verified, 2 pending, 1 rejected. Each carries
   `email`, `phone` and `whatsapp`.

2. **Private fields are serialised into public HTML.** `/profile/{id}` fetches
   the whole document through the Admin SDK and passes it to a client
   component, so the RSC payload in the page source contains `reviewNotes`,
   `reviewedBy`, `email` and `phone`. A real published profile currently
   exposes a reviewer's note and a personal phone number.

3. **Non-public creators have live profile pages.** `/profile/{id}` has no
   status gate. The rejected applicant's page returns HTTP 200 with a full
   profile and an indexable title, on a site that advertises verified
   creatives.

The directory UI itself is correct: `use-filtered-creators.ts` shows only
`verified` or `verifiedEmerging` records that are `isPublic`. That filtering is
purely client-side, so it protects the display and not the data.

The common root cause is that the full creator document travels everywhere.
Fixing each symptom in isolation would leave the next code path free to
reopen the hole, which is exactly how path 2 arose after path 1.

A contributing factor: `creatorFromFirestore` defaults `isPublic` to `true`
(`src/types/creator.ts:274`), so every application is public on arrival. The
design does not change that default, because the new rule gates on status as
well, which makes it harmless. It is recorded here so the next reader does not
mistake it for an accident.

## Goals

- No unauthenticated reader can retrieve a creator who is not verified and
  public.
- Reviewer fields never reach any client, for any creator.
- A non-public creator has no public profile page.
- The directory and the admin console keep working, both in real time.

## Non-goals

- `users` and `waitlist`. Both are already correctly locked down and return
  403 to an unauthenticated reader. Not touched.
- The storage write rule. `storage.rules` allows unauthenticated image uploads
  under 6MB. That is a real problem and a separate fix.
- What a verified creator's profile displays. Contact details are a deliberate
  product feature (see Decision 2).
- Changing the `isPublic` default.

## Decisions

1. **A creator who is not verified-and-public is visible only to admins and to
   the creator themselves.** Nobody else can read the record, and
   `/profile/{id}` returns 404 rather than a "not available" page, so the URL
   does not confirm that the person ever applied. Keeping owner access means a
   future "your application status" screen needs no new server route.

2. **Contact details stay public for verified creators.** `phone`, `whatsapp`
   and a `mailto:` for `email` are rendered deliberately by
   `src/components/profile/link-up-card.tsx`. That is how a client reaches a
   creator, and it is the product working as intended. The leak is those fields
   for pending and rejected people, which Decision 1 closes.

3. **Reviewer fields move to an admin-only subcollection**, rather than being
   stripped at the boundary. Stripping would work today and is less effort, but
   the fields would remain in the document, so any future read path that
   forgets to strip reopens the exact hole being closed now. Moving them makes
   the leak structurally impossible: the data is not in the document to
   serialise.

4. **Both the directory and the admin console keep client-side real-time
   queries.** Firestore rejects a query that could return an unreadable
   document, so the directory's query gains `where` clauses matching the rule.
   The admin console keeps its unconstrained query, which still succeeds
   because the admin branch of the rule short-circuits before the per-document
   conditions.

## The public shape

`Creator` keeps its current fields and remains the type admins and owners see.

A new `PublicCreator` omits `reviewNotes`, `reviewedBy`, `reviewedAt` and
`reapplyAfter`. A single `toPublicCreator(creator: Creator): PublicCreator`
function is the only way a creator reaches a client component.

After Decision 3 the reviewer fields are gone from the document anyway, so
`toPublicCreator` is belt and braces rather than the mechanism. It stays
because it makes the intended boundary explicit and gives one place to remove a
field from in future.

## Firestore rules

`/creators/{id}` read becomes, in effect:

- an admin, or
- the owner (`resource.data.userId == request.auth.uid`, guarded against the
  `userId` being null), or
- `resource.data.isPublic == true` and
  `resource.data.status in ['verified', 'verifiedEmerging']`.

Write rules are unchanged. They already prevent a creator editing their own
`status`, `isPublic` or `isVerified`.

`/creators/{id}/review/{doc}` is admin-only for read and write.

## Queries

- **Directory** (`subscribeCreators`): gains
  `where('isPublic', '==', true)` and
  `where('status', 'in', ['verified', 'verifiedEmerging'])`.
  This needs a composite index, which goes in `firestore.indexes.json` and is
  deployed before the rule so the directory is never briefly broken.
- **Admin console**: keeps its unconstrained subscription. It runs only for
  signed-in admins, for whom the rule's admin branch allows the query.
- **Profile pages**: `fetchCreatorServer` gains a public variant that returns
  `null` unless the creator is verified-and-public. Admins and the owner reach
  the full record.

The existing `fetchPublicCreatorIdsServer` already filters on `isPublic` only.
It gains the same status condition so it cannot list a pending creator.

## Migration

One script, idempotent, run per environment, in the same shape as
`scripts/migrate-content.mjs`:

For each creator document, if any of the four reviewer fields is present and
non-empty, write them to `creators/{id}/review/current` and delete them from
the parent document. Report the count of documents changed, so "moved 11" and
"moved 0" do not look the same.

Run against staging first, verify, then production.

## Ordering

The order matters because each step is live:

1. Composite index deployed (safe on its own).
2. Directory query constrained (safe: still permitted by the current open
   rule).
3. Reviewer fields migrated to the subcollection, admin console reading and
   writing there.
4. Profile route gated, `toPublicCreator` in place.
5. Rule tightened last, once nothing depends on the open read any more.

Reversing 2 and 5 would break the directory the moment the rule landed.

## Verification

The current holes are the tests. Each was used to find the problem and must be
re-run against the live sites, staging first.

- An unauthenticated Firestore REST query returns 8 creator documents, not 11,
  and none has `status` of `pending` or `rejected`.
- No public profile page's HTML contains `reviewNotes` or `reviewedBy`.
- The rejected creator's `/profile/{id}` returns 404 to a stranger.
- An admin sees all 11 records in the admin console, with review notes intact.
- The directory still lists 8 creators, and filtering still works.
- A verified creator's Link up card still shows phone, WhatsApp and the mailto
  link.
- A signed-in creator can still read their own non-public record.

## Risks

- **A wrong rule takes the live directory down.** Mitigated by the ordering
  above and by verifying on staging first. The rule is the last step and the
  easiest to revert.
- **The composite index must exist before the constrained query ships**, or the
  directory throws. It is step 1 for that reason.
- **The migration is destructive**: it deletes fields from the parent document.
  It writes the subcollection document first and only then deletes, so a
  failure between the two leaves the data duplicated rather than lost.
- **Owner access depends on `userId`,** which is nullable and null on records
  created before it was tracked. Those records are readable by admins only,
  which is correct but means an owner of an old record cannot see it. Worth
  knowing rather than fixing here.
