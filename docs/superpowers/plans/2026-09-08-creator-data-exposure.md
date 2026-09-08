# Creator Data Exposure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop unauthenticated readers retrieving creators who are not verified and public, and stop reviewer fields reaching any client.

**Architecture:** The full creator document currently travels everywhere. This plan puts three narrow paths in its place: a constrained public query for the directory, an owner query for a creator's own dashboard, and an unconstrained admin query. Reviewer fields move out of the document into an admin-only subcollection so no future read path can serialise them. The Firestore read rule is tightened last, once nothing depends on the open read.

**Tech Stack:** Next.js 16 (App Router, standalone output), Firebase Firestore (client SDK for realtime reads, Admin SDK server-side), firebase-tools CLI for rules and indexes, vitest, Docker Compose, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-09-08-creator-data-exposure-design.md`

## Global Constraints

- No em dashes or en dashes in any file content, comment, commit message, or PR body. Regular hyphen, comma, parentheses, colon, or a new sentence.
- No Claude/AI/LLM references in commit messages.
- Work goes to `develop` first. Every push to `develop` deploys staging; every push to `main` deploys production. Do not push to `main` until the change has run on staging.
- **Rules and indexes are NOT deployed by the GitHub Actions pipeline.** They are deployed explicitly with `npx firebase-tools deploy --only firestore:rules,firestore:indexes --project <alias>`. Aliases are `staging` (kelele-genius-staging) and `prod` (kelele-genius). Always staging first.
- **This plan changes live production data and live access rules.** The ordering in the spec is load bearing: index, then queries, then subcollection, then migration, then profile gating, then the rule. Reversing queries and rule breaks the live directory the moment the rule lands, because Firestore rejects any query that could return an unreadable document.
- Local development points at the `kelele-genius-staging` Firebase project. Never repoint it at `kelele-genius`.
- Server is `root@62.169.31.146`, shared with more than thirty unrelated sites. Reload nginx, never restart. Never prune Docker volumes or networks there.
- Never use a hard `as` cast on external data. Use `is` checks or optional chaining.
- Comments explain "why", not "what".
- Never change or rotate an existing credential without asking the user first.
- Production is `genius.kelelecollective.org`; staging is `genius-staging.fikia.app` behind HTTP basic auth, also reachable on the host at `127.0.0.1:8035`.

## Deviation from the spec

One, found by checking every call site rather than assuming. The spec describes a public query and an admin query. There are in fact **three** shapes needed, because `useCreators` has four call sites:

- `src/app/(app)/admin/page.tsx:106` needs every creator.
- `src/app/(app)/dashboard/page.tsx:66` (`CreativeDashboardBody`) finds the signed-in creator's OWN record with `creators.find(c => c.userId === uid)`. That record is frequently `pending`, so a public-only query would leave a new applicant staring at an empty dashboard.
- `src/app/(app)/dashboard/page.tsx:207` (`FinderDashboardBody`) filters public creators by bookmark id.
- `src/components/auth/background-cards.tsx:91` shows public creators behind the auth screen.

So the split is public, owner, admin. This is consistent with the spec's Decision 1, which already grants owner read access; the spec simply did not trace which screen depended on it.

## Prerequisites

None. Everything needed is already in the repo and the credentials are already configured. `npx firebase-tools` is authenticated as the account that owns both projects.

---

### Task 1: Composite index for the public creator query

The directory's query will filter on two fields at once, which Firestore cannot serve without a composite index. Deploying the index first means the constrained query in Task 2 works the moment it ships. Doing it in the other order gives a broken directory and a console error telling you to create the index.

**Files:**
- Modify: `firestore.indexes.json`

**Interfaces:**
- Produces: a deployed composite index on `creators` over `isPublic` then `status`, which Task 2's query requires.

- [ ] **Step 1: Add the index definition**

Replace the contents of `firestore.indexes.json`:

```json
{
  "indexes": [
    {
      "collectionGroup": "creators",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "isPublic", "order": "ASCENDING" },
        { "fieldPath": "status", "order": "ASCENDING" }
      ]
    }
  ],
  "fieldOverrides": []
}
```

The field order matters and must match the order the query filters in. Firestore will not use an index whose field order differs.

- [ ] **Step 2: Deploy the index to staging**

```bash
npx firebase-tools deploy --only firestore:indexes --project staging
```

- [ ] **Step 3: Deploy the index to production**

```bash
npx firebase-tools deploy --only firestore:indexes --project prod
```

An index is additive and affects no existing query, so deploying it to production before the rest of the work is safe and is what makes the later steps safe.

- [ ] **Step 4: Confirm both indexes are enabled, not still building**

```bash
npx firebase-tools firestore:indexes --project staging
npx firebase-tools firestore:indexes --project prod
```

Expected: the `creators` index listed for both. A query against a still-building index fails, so if either shows as building, wait and re-run before starting Task 2.

- [ ] **Step 5: Commit**

```bash
git add firestore.indexes.json
git commit -m "Add composite index for the public creator query"
```

---

### Task 2: Split client creator queries into public, owner, and admin

Deliverable: the directory, the auth background and the finder dashboard read only verified-and-public creators; the creative dashboard reads its own record; the admin console reads everything. Nothing about what a user sees changes, because the UI already filtered to exactly this set client-side. This is the step that makes the rule in Task 6 safe.

**Files:**
- Modify: `src/lib/firestore/creators.ts` (replace `subscribeCreators`)
- Modify: `src/hooks/use-creators.ts` (three hooks)
- Modify: `src/hooks/use-filtered-creators.ts:34-45` (`useVerifiedCreators`)
- Modify: `src/app/(app)/admin/page.tsx:106`
- Modify: `src/app/(app)/dashboard/page.tsx:66` and `:207`
- Modify: `src/components/auth/background-cards.tsx:91`

**Interfaces:**
- Consumes: the composite index from Task 1.
- Produces:
  - `subscribeCreators(onNext, onError?)` unchanged in signature but now constrained to public creators
  - `subscribeAllCreators(onNext, onError?)` unconstrained, for admins
  - `subscribeMyCreators(uid, onNext, onError?)` filtered to `userId == uid`
  - Hooks `useCreators()`, `useAllCreators()`, `useMyCreator(uid)` from `@/hooks/use-creators`

- [ ] **Step 1: Replace the subscription functions**

In `src/lib/firestore/creators.ts`, add the `query` and `where` imports to the existing `firebase/firestore` import, and replace `subscribeCreators` with these three functions:

```ts
// Three shapes, one per audience, because Firestore rejects a query that
// could return a document the reader is not allowed to read. Each of these
// matches one branch of the read rule in firestore.rules.
const PUBLIC_STATUSES = ["verified", "verifiedEmerging"] as const;

function mapSnapshot(
  docs: { id: string; data: () => Record<string, unknown> }[],
): Creator[] {
  return docs.map((d) => creatorFromFirestore(d.id, d.data()));
}

/** Verified, public creators. The directory, the auth background, bookmarks. */
export function subscribeCreators(
  onNext: (creators: Creator[]) => void,
  onError?: (e: unknown) => void,
): () => void {
  return onSnapshot(
    query(
      creatorsCol,
      where("isPublic", "==", true),
      where("status", "in", [...PUBLIC_STATUSES]),
    ),
    (snap) => onNext(mapSnapshot(snap.docs)),
    (err) => onError?.(err),
  );
}

/** Every creator. Admin console only: the rule's admin branch permits it. */
export function subscribeAllCreators(
  onNext: (creators: Creator[]) => void,
  onError?: (e: unknown) => void,
): () => void {
  return onSnapshot(
    creatorsCol,
    (snap) => onNext(mapSnapshot(snap.docs)),
    (err) => onError?.(err),
  );
}

/**
 * The signed-in user's own record, whatever its status. A creative who has
 * applied but is still pending must be able to see their own application, and
 * their record is not public by definition.
 */
export function subscribeMyCreators(
  uid: string,
  onNext: (creators: Creator[]) => void,
  onError?: (e: unknown) => void,
): () => void {
  return onSnapshot(
    query(creatorsCol, where("userId", "==", uid)),
    (snap) => onNext(mapSnapshot(snap.docs)),
    (err) => onError?.(err),
  );
}
```

- [ ] **Step 2: Add the matching hooks**

Rewrite `src/hooks/use-creators.ts`, keeping the existing React Query plus `onSnapshot` pattern and giving each subscription its own cache key so the three never overwrite each other:

```tsx
"use client";

import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  subscribeAllCreators,
  subscribeCreators,
  subscribeMyCreators,
} from "@/lib/firestore/creators";
import type { Creator } from "@/types/creator";

type Result = { creators: Creator[]; isLoading: boolean; error: unknown };

// Distinct keys on purpose. The admin query returns a superset of the public
// one, and sharing a key would let whichever subscription fired last decide
// what every screen sees.
function useCreatorSubscription(
  key: readonly unknown[],
  subscribe: (
    onNext: (creators: Creator[]) => void,
    onError?: (e: unknown) => void,
  ) => () => void,
  enabled = true,
): Result {
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery<Creator[]>({
    queryKey: key,
    queryFn: () =>
      Promise.resolve(queryClient.getQueryData<Creator[]>(key) ?? []),
    staleTime: Infinity,
    enabled,
  });

  useEffect(() => {
    if (!enabled) return;
    const unsub = subscribe(
      (creators) => queryClient.setQueryData<Creator[]>(key, creators),
      (err) => {
        // eslint-disable-next-line no-console
        console.error("creators subscription error", err);
      },
    );
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryClient, enabled, JSON.stringify(key)]);

  return { creators: data ?? [], isLoading, error };
}

/** Verified, public creators. Safe for signed-out visitors. */
export function useCreators(): Result {
  return useCreatorSubscription(["creators", "public"], subscribeCreators);
}

/** Every creator. Admin screens only. */
export function useAllCreators(): Result {
  return useCreatorSubscription(["creators", "all"], subscribeAllCreators);
}

/** The signed-in user's own creator record, whatever its status. */
export function useMyCreator(uid: string | null | undefined): {
  creator: Creator | null;
  isLoading: boolean;
} {
  const { creators, isLoading } = useCreatorSubscription(
    ["creators", "mine", uid ?? "none"],
    (onNext, onError) => subscribeMyCreators(uid ?? "", onNext, onError),
    Boolean(uid),
  );
  return { creator: creators[0] ?? null, isLoading };
}
```

- [ ] **Step 3: Point the admin console at the admin query**

In `src/app/(app)/admin/page.tsx`, change the import on line 23 to `import { useAllCreators } from "@/hooks/use-creators";` and line 106 to `const { creators, isLoading } = useAllCreators();`.

- [ ] **Step 4: Point the creative dashboard at the owner query**

In `src/app/(app)/dashboard/page.tsx`, replace the body of `CreativeDashboardBody`'s data access. It currently reads:

```tsx
  const { creators, isLoading } = useCreators();
  const myProfile = useMemo(
    () => creators.find((c) => c.userId === uid),
    [creators, uid],
  );
```

Replace with:

```tsx
  // The owner query, not the public one: an applicant who is still pending
  // has no public record and must still see their own application here.
  const { creator: myProfile, isLoading } = useMyCreator(uid);
```

Add `useMyCreator` to the import on line 8 and remove the now-unused `useMemo` import if nothing else in the file uses it.

`FinderDashboardBody` at line 207 keeps `useCreators()` unchanged: bookmarks only ever point at public creators.

- [ ] **Step 5: Verify the build and the existing tests**

```bash
npm test && npm run build
```

Expected: 19 tests pass, build succeeds.

- [ ] **Step 6: Verify against the real staging dataset in a browser**

```bash
npx next dev --port 3005
```

Local points at `kelele-genius-staging`. Check:
1. `http://localhost:3005/` lists creators and the filters still work.
2. Sign in as an admin and open `/admin`. Every creator is listed, including pending and rejected ones.
3. Open the browser devtools console. There must be no Firestore index error. If one appears naming a missing index, Task 1's index has not finished building.

Read the screen, not just the status code. A directory rendering zero creators looks like a working page.

- [ ] **Step 7: Commit and push**

```bash
git add src/lib/firestore/creators.ts src/hooks/use-creators.ts \
        "src/app/(app)/admin/page.tsx" "src/app/(app)/dashboard/page.tsx"
git commit -m "Split creator queries into public, owner and admin shapes"
git push origin develop
gh run watch
```

- [ ] **Step 8: Verify the deployed staging site still lists creators**

```bash
ssh root@62.169.31.146 'curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8035/'
```

Expected 200. The directory renders client-side, so also load `https://genius-staging.fikia.app/` in a browser (basic auth applies) and confirm creator cards appear.

---

### Task 3: Move reviewer fields to an admin-only subcollection

Deliverable: the admin console reads and writes review data at `creators/{id}/review/current`, with a fallback to the parent document's fields so it keeps working before the migration runs. Nothing is deleted in this task.

**Files:**
- Modify: `firestore.rules` (add the `review` subcollection match)
- Create: `src/lib/firestore/creator-review.ts`
- Modify: `src/app/(app)/admin/page.tsx` (review card reads and writes the subcollection)
- Create: `src/lib/firestore/creator-review.test.ts`

**Interfaces:**
- Produces:
  - type `CreatorReview = { reviewNotes: string; reviewedBy: string; reviewedAt: string; reapplyAfter: string }`
  - `fetchCreatorReview(id: string): Promise<CreatorReview | null>`
  - `saveCreatorReview(id: string, review: CreatorReview): Promise<void>`
  - `reviewFromCreator(creator: Creator): CreatorReview` for the pre-migration fallback

- [ ] **Step 1: Add the subcollection rule**

In `firestore.rules`, inside the `match /creators/{id}` block and after the existing `allow delete` line, add:

```
      // Reviewer notes are internal. They live here rather than on the creator
      // document so no read path that returns a creator can serialise them.
      match /review/{doc} {
        allow read, write: if isAdmin();
      }
```

- [ ] **Step 2: Deploy the rule to staging and production**

```bash
npx firebase-tools deploy --only firestore:rules --project staging
npx firebase-tools deploy --only firestore:rules --project prod
```

This change only adds access to a subcollection nothing writes yet, so it cannot affect anything live.

- [ ] **Step 3: Write the failing test for the fallback shape**

Create `src/lib/firestore/creator-review.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { reviewFromCreator } from "./creator-review";

describe("reviewFromCreator", () => {
  it("lifts the four reviewer fields off a creator", () => {
    const creator = {
      reviewNotes: "Portfolio needs more variety.",
      reviewedBy: "Tobi",
      reviewedAt: "2026-08-01",
      reapplyAfter: "2026-11-01",
      name: "ignored",
    };
    expect(reviewFromCreator(creator)).toEqual({
      reviewNotes: "Portfolio needs more variety.",
      reviewedBy: "Tobi",
      reviewedAt: "2026-08-01",
      reapplyAfter: "2026-11-01",
    });
  });

  it("returns empty strings when the fields are absent", () => {
    expect(reviewFromCreator({})).toEqual({
      reviewNotes: "",
      reviewedBy: "",
      reviewedAt: "",
      reapplyAfter: "",
    });
  });
});
```

- [ ] **Step 4: Run the test to verify it fails**

Run: `npm test`
Expected: FAIL, cannot resolve `./creator-review`.

- [ ] **Step 5: Create the review module**

Create `src/lib/firestore/creator-review.ts`:

```ts
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase/client";

export type CreatorReview = {
  reviewNotes: string;
  reviewedBy: string;
  reviewedAt: string;
  reapplyAfter: string;
};

const EMPTY: CreatorReview = {
  reviewNotes: "",
  reviewedBy: "",
  reviewedAt: "",
  reapplyAfter: "",
};

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

/**
 * Reads the four reviewer fields off a creator-shaped object. Used as the
 * fallback for records the migration has not moved yet, and nowhere else once
 * it has run.
 */
export function reviewFromCreator(
  creator: Record<string, unknown>,
): CreatorReview {
  return {
    reviewNotes: str(creator.reviewNotes),
    reviewedBy: str(creator.reviewedBy),
    reviewedAt: str(creator.reviewedAt),
    reapplyAfter: str(creator.reapplyAfter),
  };
}

// One document per creator. A fixed id keeps the write idempotent and means a
// reviewer never creates a second, competing note.
const REVIEW_DOC = "current";

export async function fetchCreatorReview(
  id: string,
): Promise<CreatorReview | null> {
  const snap = await getDoc(doc(db, "creators", id, "review", REVIEW_DOC));
  if (!snap.exists()) return null;
  return reviewFromCreator(snap.data() ?? {});
}

export async function saveCreatorReview(
  id: string,
  review: CreatorReview,
): Promise<void> {
  await setDoc(
    doc(db, "creators", id, "review", REVIEW_DOC),
    { ...review, updatedAt: serverTimestamp() },
    { merge: true },
  );
}

export const EMPTY_REVIEW = EMPTY;
```

- [ ] **Step 6: Run the test to verify it passes**

Run: `npm test`
Expected: PASS, 21 tests total.

- [ ] **Step 7: Point the admin review card at the subcollection**

In `src/app/(app)/admin/page.tsx`, add to the imports:

```tsx
import {
  EMPTY_REVIEW,
  fetchCreatorReview,
  reviewFromCreator,
  saveCreatorReview,
  type CreatorReview,
} from "@/lib/firestore/creator-review";
```

In the review card component (the one whose state currently starts `const [notes, setNotes] = useState(creator.reviewNotes);` around line 318), replace that line with:

```tsx
  // Falls back to the creator document for records the migration has not moved
  // yet. After the migration runs, the subcollection always answers.
  const [review, setReview] = useState<CreatorReview>(EMPTY_REVIEW);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const stored = await fetchCreatorReview(creator.id);
        const resolved = stored ?? reviewFromCreator({ ...creator });
        if (cancelled) return;
        setReview(resolved);
        setNotes(resolved.reviewNotes);
      } catch (err) {
        // Loud on purpose: silently showing an empty note box would invite a
        // reviewer to overwrite notes they simply could not see.
        // eslint-disable-next-line no-console
        console.error("failed to load review notes", err);
        toast.error("Could not load review notes for this creator");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [creator]);
```

Add `useEffect` to the `react` import at the top of the file.

- [ ] **Step 8: Split the write so reviewer fields go to the subcollection**

Still in the review card, `setStatus` currently builds one patch containing status, isPublic and the four reviewer fields. Split it:

```tsx
      const now = new Date().toISOString().slice(0, 10);
      const trimmedNotes = notes.trim();

      const patch: Record<string, unknown> = { status };
      if (opts.publish !== undefined) patch.isPublic = opts.publish;

      // Soft reject -> reapply in 30 days; hard reject -> 90 days.
      const reapplyAfter =
        status === "notYet"
          ? addDaysIso(30)
          : status === "rejected"
            ? addDaysIso(90)
            : review.reapplyAfter;

      const nextReview: CreatorReview = {
        reviewNotes: trimmedNotes,
        reviewedBy: reviewerName,
        reviewedAt: now,
        reapplyAfter,
      };

      // The creator document carries no reviewer fields any more. Write the
      // subcollection first: if the status update then fails, the notes are
      // still saved rather than lost.
      await saveCreatorReview(creator.id, nextReview);
      await updateCreator(creator.id, patch);
      setReview(nextReview);
```

Then replace the display of `creator.reapplyAfter` (around line 387) with `review.reapplyAfter`, keeping the same markup.

- [ ] **Step 9: Verify in a browser against staging**

```bash
npm test && npm run build && npx next dev --port 3005
```

Sign in as an admin, open `/admin`, expand a creator with existing notes. The notes must appear (via the fallback, since nothing is migrated yet). Change a status and confirm:
1. The status change persists after a reload.
2. The note persists after a reload.
3. `creators/{id}/review/current` now exists, checked in the Firebase console or with a query.

- [ ] **Step 10: Commit and push**

```bash
git add firestore.rules src/lib/firestore/creator-review.ts \
        src/lib/firestore/creator-review.test.ts "src/app/(app)/admin/page.tsx"
git commit -m "Move creator reviewer fields to an admin only subcollection"
git push origin develop
gh run watch
```

---

### Task 4: Migrate reviewer fields out of the creator documents

Deliverable: no creator document in either project carries `reviewNotes`, `reviewedBy`, `reviewedAt` or `reapplyAfter`. This is the step that actually closes the profile-page leak, because the fields stop existing where the Admin SDK reads them.

**Files:**
- Create: `scripts/migrate-creator-reviews.mjs`

**Interfaces:**
- Consumes: the `review` subcollection rule from Task 3.

- [ ] **Step 1: Write the migration script**

Create `scripts/migrate-creator-reviews.mjs`:

```js
// One-off, idempotent migration. Moves the four reviewer fields off each
// creator document into creators/{id}/review/current.
//
//   GOOGLE_APPLICATION_CREDENTIALS=<path to service account json> \
//   node scripts/migrate-creator-reviews.mjs --project <projectId> [--apply]
//
// Without --apply it reports what it would do and writes nothing.
import admin from "firebase-admin";
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const projectFlag = args.indexOf("--project");
const projectId = projectFlag === -1 ? null : args[projectFlag + 1];
const apply = args.includes("--apply");
const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;

if (!projectId) {
  console.error("Missing --project. Pass the Firebase project id.");
  process.exit(1);
}
if (!keyPath) {
  console.error("Missing GOOGLE_APPLICATION_CREDENTIALS.");
  process.exit(1);
}

const sa = JSON.parse(readFileSync(keyPath, "utf8"));
if (sa.project_id !== projectId) {
  // The whole point of this guard is that running the production migration
  // with the staging key, or the reverse, is otherwise silent.
  console.error(
    `Service account is for ${sa.project_id} but --project says ${projectId}. Refusing.`,
  );
  process.exit(1);
}

admin.initializeApp({ credential: admin.credential.cert(sa) });
const db = admin.firestore();

const FIELDS = ["reviewNotes", "reviewedBy", "reviewedAt", "reapplyAfter"];

const snap = await db.collection("creators").get();
let moved = 0;
let skipped = 0;

for (const docSnap of snap.docs) {
  const data = docSnap.data();
  const present = FIELDS.filter(
    (f) => typeof data[f] === "string" && data[f].length > 0,
  );
  if (present.length === 0) {
    skipped += 1;
    continue;
  }

  const review = {};
  for (const f of FIELDS) {
    review[f] = typeof data[f] === "string" ? data[f] : "";
  }

  console.log(`  ${docSnap.id}: moving ${present.join(", ")}`);

  if (apply) {
    // Write the copy BEFORE deleting the originals. A failure between the two
    // leaves the data duplicated, which is recoverable; the reverse is not.
    await db
      .collection("creators")
      .doc(docSnap.id)
      .collection("review")
      .doc("current")
      .set(review, { merge: true });

    const deletions = {};
    for (const f of FIELDS) deletions[f] = admin.firestore.FieldValue.delete();
    await db.collection("creators").doc(docSnap.id).update(deletions);
  }
  moved += 1;
}

console.log(
  `${apply ? "Moved" : "Would move"} ${moved} document(s); ${skipped} had nothing to move.`,
);
process.exit(0);
```

- [ ] **Step 2: Dry run against staging**

```bash
GOOGLE_APPLICATION_CREDENTIALS=/home/phi/.config/kelele/service-account-staging.json \
  node scripts/migrate-creator-reviews.mjs --project kelele-genius-staging
```

Read the count. It must be a number you can explain. "Would move 0" on a project you know has review notes means the script is looking in the wrong place, not that there is nothing to do.

- [ ] **Step 3: Apply to staging**

```bash
GOOGLE_APPLICATION_CREDENTIALS=/home/phi/.config/kelele/service-account-staging.json \
  node scripts/migrate-creator-reviews.mjs --project kelele-genius-staging --apply
```

- [ ] **Step 4: Verify staging documents no longer carry the fields**

```bash
curl -s "https://firestore.googleapis.com/v1/projects/kelele-genius-staging/databases/(default)/documents/creators?pageSize=50" \
  | grep -c "reviewNotes"
```

Expected: `0`.

- [ ] **Step 5: Verify the admin console still shows the notes on staging**

Open `/admin` on staging as an admin, expand a creator that had notes, and confirm they still display. They now come from the subcollection rather than the fallback.

- [ ] **Step 6: Dry run, then apply, against production**

```bash
GOOGLE_APPLICATION_CREDENTIALS=/home/phi/.config/kelele/service-account.json \
  node scripts/migrate-creator-reviews.mjs --project kelele-genius

GOOGLE_APPLICATION_CREDENTIALS=/home/phi/.config/kelele/service-account.json \
  node scripts/migrate-creator-reviews.mjs --project kelele-genius --apply
```

Production currently has exactly one creator with a non-empty `reviewNotes` (the rejected one), so expect "Would move 1" then "Moved 1". A different number means look before applying.

- [ ] **Step 7: Verify production, including the live page**

```bash
curl -s "https://firestore.googleapis.com/v1/projects/kelele-genius/databases/(default)/documents/creators?pageSize=50" | grep -c "reviewNotes"
curl -s https://genius.kelelecollective.org/profile/7vbHyUUZFdwfa21XTrQh | grep -c "reviewNotes"
```

Expected: `0` and `0`. The second is the leak this task exists to close: that page previously carried a reviewer's note in its HTML.

- [ ] **Step 8: Commit**

```bash
git add scripts/migrate-creator-reviews.mjs
git commit -m "Add the creator review migration script"
git push origin develop
```

---

### Task 5: Public creator shape and profile route gating

Deliverable: `/profile/{id}` returns 404 for a creator who is not verified-and-public, and no client component receives reviewer fields even if a document somehow still has them.

**Files:**
- Modify: `src/types/creator.ts` (add `PublicCreator` and `toPublicCreator`)
- Create: `src/types/creator-public.test.ts`
- Modify: `src/lib/firestore/creators-server.ts`
- Modify: `src/app/(app)/profile/[id]/page.tsx`
- Modify: `src/app/(app)/@modal/(.)profile/[id]/page.tsx`

**Interfaces:**
- Produces:
  - `type PublicCreator = Omit<Creator, "reviewNotes" | "reviewedBy" | "reviewedAt" | "reapplyAfter">`
  - `toPublicCreator(creator: Creator): PublicCreator`
  - `fetchPublicCreatorServer(id: string): Promise<PublicCreator | null>`

- [ ] **Step 1: Write the failing test**

Create `src/types/creator-public.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { creatorFromFirestore, toPublicCreator } from "./creator";

describe("toPublicCreator", () => {
  it("drops every reviewer field", () => {
    const creator = creatorFromFirestore("abc", {
      name: "Brian Kizza",
      reviewNotes: "Portfolio needs more variety.",
      reviewedBy: "Tobi",
      reviewedAt: "2026-08-01",
      reapplyAfter: "2026-11-01",
    });
    const pub = toPublicCreator(creator);
    const serialised = JSON.stringify(pub);
    for (const field of [
      "reviewNotes",
      "reviewedBy",
      "reviewedAt",
      "reapplyAfter",
    ]) {
      expect(serialised).not.toContain(field);
    }
    expect(serialised).not.toContain("Portfolio needs more variety");
  });

  it("keeps the fields the profile page renders", () => {
    const creator = creatorFromFirestore("abc", {
      name: "Brian Kizza",
      email: "brian@example.com",
      phone: "+256 700 000 000",
      bio: "3D artist",
    });
    const pub = toPublicCreator(creator);
    expect(pub.name).toBe("Brian Kizza");
    expect(pub.email).toBe("brian@example.com");
    expect(pub.phone).toBe("+256 700 000 000");
  });
});
```

The serialised-string assertion is deliberate. Checking `pub.reviewNotes === undefined` would pass against an object that still carries the key with an empty value, and the defect being prevented is a field reaching an HTML payload.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test`
Expected: FAIL, `toPublicCreator` is not exported.

- [ ] **Step 3: Add the public shape**

In `src/types/creator.ts`, after the `Creator` interface, add:

```ts
const REVIEW_FIELDS = [
  "reviewNotes",
  "reviewedBy",
  "reviewedAt",
  "reapplyAfter",
] as const;

export type PublicCreator = Omit<Creator, (typeof REVIEW_FIELDS)[number]>;

/**
 * The only shape a creator may take when it crosses into a client component.
 * The reviewer fields moved to an admin only subcollection, so in normal
 * operation there is nothing to strip; this stays as the explicit boundary and
 * as insurance against a document written before that migration.
 */
export function toPublicCreator(creator: Creator): PublicCreator {
  const copy: Record<string, unknown> = { ...creator };
  for (const field of REVIEW_FIELDS) delete copy[field];
  return copy as unknown as PublicCreator;
}
```

The single cast is on an object this function just built, not on external data, which is why it does not violate the no-hard-casts rule.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test`
Expected: PASS, 23 tests total.

- [ ] **Step 5: Add the gated server fetch**

In `src/lib/firestore/creators-server.ts`, add the status gate and the public fetch, and tighten the id listing:

```ts
import { toPublicCreator, type PublicCreator } from "@/types/creator";

const PUBLIC_STATUSES = ["verified", "verifiedEmerging"];

function isPubliclyVisible(creator: Creator): boolean {
  return creator.isPublic && PUBLIC_STATUSES.includes(creator.status);
}

/**
 * Returns null for a creator who is not verified and public, so an unverified
 * or rejected applicant has no page rather than a page that says they were
 * turned down. The URL must not confirm that someone ever applied.
 */
export async function fetchPublicCreatorServer(
  id: string,
): Promise<PublicCreator | null> {
  const creator = await fetchCreatorServer(id);
  if (!creator || !isPubliclyVisible(creator)) return null;
  return toPublicCreator(creator);
}
```

And change `fetchPublicCreatorIdsServer` so it cannot list a pending creator:

```ts
export async function fetchPublicCreatorIdsServer(): Promise<string[]> {
  const snap = await adminDb
    .collection("creators")
    .where("isPublic", "==", true)
    .where("status", "in", PUBLIC_STATUSES)
    .select()
    .get();
  return snap.docs.map((d) => d.id);
}
```

Keep `fetchCreatorServer` exported and unchanged: it is the admin and owner path.

- [ ] **Step 6: Gate both profile routes**

In `src/app/(app)/profile/[id]/page.tsx`, change both `fetchCreatorServer` calls (the one in `generateMetadata` and the one in the page) to `fetchPublicCreatorServer`, and update the import. The `if (!creator) notFound();` line already does the right thing once the fetch is gated.

Make the identical change in `src/app/(app)/@modal/(.)profile/[id]/page.tsx`.

`ProfileContent` takes a `creator` prop typed `Creator`. Change that prop type to `PublicCreator` in `src/components/profile/profile-content.tsx` and follow the type errors: any child component that reads a reviewer field will now fail to compile, which is the point. None should, since the profile UI never displayed them.

- [ ] **Step 7: Verify build, tests, and the two behaviours in a browser**

```bash
npm test && npm run build && npx next dev --port 3005
```

Against the staging dataset:
1. A verified creator's `/profile/{id}` renders fully, and the Link up card still shows phone, WhatsApp and the mailto link.
2. A pending or rejected creator's `/profile/{id}` returns the 404 page.
3. View source on the verified profile and confirm `reviewNotes` does not appear.

- [ ] **Step 8: Commit and push**

```bash
git add src/types/creator.ts src/types/creator-public.test.ts \
        src/lib/firestore/creators-server.ts \
        "src/app/(app)/profile/[id]/page.tsx" \
        "src/app/(app)/@modal/(.)profile/[id]/page.tsx" \
        src/components/profile/profile-content.tsx
git commit -m "Gate profile pages on public status and strip reviewer fields"
git push origin develop
gh run watch
```

- [ ] **Step 9: Verify on the deployed staging container**

```bash
ssh root@62.169.31.146 'curl -s -o /dev/null -w "verified: %{http_code}\n" http://127.0.0.1:8035/profile/<a verified id>'
ssh root@62.169.31.146 'curl -s -o /dev/null -w "rejected: %{http_code}\n" http://127.0.0.1:8035/profile/<a rejected id>'
```

Expected: 200 and 404. Get the ids by querying the staging dataset first; do not guess them.

---

### Task 6: Tighten the Firestore read rule

The last step, and the one that closes the original hole. Everything before it exists so that this rule breaks nothing.

**Files:**
- Modify: `firestore.rules`

**Interfaces:**
- Consumes: the constrained queries from Task 2 and the composite index from Task 1.

- [ ] **Step 1: Replace the read rule**

In `firestore.rules`, replace `allow read: if true;` inside `match /creators/{id}` with:

```
      // Three readers, matching the three query shapes in
      // src/lib/firestore/creators.ts. Firestore rejects any query that could
      // return a document the caller cannot read, so a query that does not
      // match one of these branches fails outright rather than filtering.
      allow read: if isAdmin()
        || (isSignedIn()
            && resource.data.userId is string
            && resource.data.userId == request.auth.uid)
        || (resource.data.isPublic == true
            && resource.data.status in ['verified', 'verifiedEmerging']);
```

The `userId is string` guard matters: `userId` is nullable and is null on records created before it was tracked, and a null compared against a uid would otherwise be evaluated per request for no benefit.

- [ ] **Step 2: Deploy to staging only**

```bash
npx firebase-tools deploy --only firestore:rules --project staging
```

- [ ] **Step 3: Verify the hole is closed on staging**

```bash
curl -s "https://firestore.googleapis.com/v1/projects/kelele-genius-staging/databases/(default)/documents/creators?pageSize=50" \
  | python3 -c "
import sys, json
docs = json.load(sys.stdin).get('documents', [])
from collections import Counter
statuses = Counter(d['fields'].get('status', {}).get('stringValue', '(none)') for d in docs)
print('unauthenticated read returned', len(docs), 'documents')
print('by status:', dict(statuses))
"
```

Expected: only `verified` and `verifiedEmerging` documents. Any `pending` or `rejected` in that output means the rule is not doing its job.

- [ ] **Step 4: Verify nothing user-facing broke on staging**

In a browser against `https://genius-staging.fikia.app`:
1. Signed out, the directory lists creators.
2. Signed in as an admin, `/admin` still lists every creator including pending and rejected, and review notes still load.
3. Signed in as a creative whose record is pending, `/dashboard` still shows their own application.

Item 3 is the one most likely to break and the least likely to be noticed, because it only affects applicants who have not been verified yet.

- [ ] **Step 5: Deploy to production**

```bash
npx firebase-tools deploy --only firestore:rules --project prod
```

- [ ] **Step 6: Run the full verification against production**

Every item is one of the holes found on 2026-09-08.

- [ ] Unauthenticated Firestore REST returns 8 documents, none `pending` or `rejected`:
```bash
curl -s "https://firestore.googleapis.com/v1/projects/kelele-genius/databases/(default)/documents/creators?pageSize=50" | python3 -c "
import sys, json
docs = json.load(sys.stdin).get('documents', [])
print(len(docs), sorted({d['fields'].get('status', {}).get('stringValue') for d in docs}))
"
```
- [ ] No public profile HTML contains a reviewer field:
```bash
curl -s https://genius.kelelecollective.org/profile/7vbHyUUZFdwfa21XTrQh | grep -c "reviewNotes\|reviewedBy"
```
Expected `0`.
- [ ] The rejected creator's profile is gone:
```bash
curl -s -o /dev/null -w "%{http_code}\n" https://genius.kelelecollective.org/profile/bMlRH5M6gY8UClXQGn0P
```
Expected `404`.
- [ ] The directory on `https://genius.kelelecollective.org/` still lists 8 creators, checked in a browser.
- [ ] `/admin` still lists all 11 with review notes, checked in a browser as an admin.
- [ ] A verified creator's Link up card still shows phone, WhatsApp and the mailto link.

- [ ] **Step 7: Commit**

```bash
git add firestore.rules
git commit -m "Restrict creator reads to public, owner and admin"
git push origin develop
```

- [ ] **Step 8: Merge to main**

```bash
git checkout main && git merge --no-edit develop && git push origin main
gh run watch
git checkout develop
```

- [ ] **Step 9: Record the new rules in the docs**

Add to `AGENTS.md`, in its terse voice:
- Creator reads are restricted to admins, the record owner, and verified-and-public records. A client query against `creators` MUST carry `where` clauses matching one of those branches or Firestore rejects it outright.
- Reviewer notes live in `creators/{id}/review/current`, admin only. Never put them back on the creator document.
- `/profile/{id}` is gated on verified-and-public. A non-public creator has no page.

Commit and push.

---

## Self-review

**Spec coverage.** Every section of `docs/superpowers/specs/2026-09-08-creator-data-exposure-design.md` maps to a task. Problem paths 1, 2 and 3: Tasks 6, 4 and 5 respectively. Decision 1 (admins and owner only): Task 6's rule plus Task 5's gate. Decision 2 (contact stays public for verified creators): preserved explicitly by Task 5 Step 1's second test and Step 7's browser check. Decision 3 (subcollection over stripping): Tasks 3 and 4. Decision 4 (both queries stay realtime): Task 2. The public shape section: Task 5. Firestore rules section: Tasks 3 and 6. Queries section: Task 2, including `fetchPublicCreatorIdsServer` in Task 5 Step 5. Migration section: Task 4. Ordering section: the task order itself, with the reason restated in Global Constraints. All seven verification bullets appear as checkboxes in Task 6 Step 6. All four risks are addressed: rule-breaks-directory by ordering and staging-first, index-before-query by Task 1, destructive-migration by writing before deleting in Task 4 Step 1, nullable `userId` by the `is string` guard in Task 6 Step 1.

**Placeholder scan.** No TBD, no "implement later", no "similar to Task N", no "add error handling" without the code. The two `<a verified id>` markers in Task 5 Step 9 are values that must be read from the live dataset rather than hardcoded, and the step says so.

**Type consistency.** `subscribeCreators`, `subscribeAllCreators` and `subscribeMyCreators` are defined in Task 2 Step 1 and consumed by the hooks in Step 2 with matching signatures. `useCreators`, `useAllCreators` and `useMyCreator` are defined in Step 2 and used in Steps 3 and 4. `CreatorReview`, `fetchCreatorReview`, `saveCreatorReview` and `reviewFromCreator` are defined in Task 3 Step 5 and used in Steps 7 and 8. `EMPTY_REVIEW` is exported in Step 5 and imported in Step 7. `PublicCreator` and `toPublicCreator` are defined in Task 5 Step 3 and used in Steps 5 and 6. `fetchPublicCreatorServer` is defined in Step 5 and used in Step 6. The four reviewer field names are spelled identically in the spec, the migration script, the review module, the public shape and the rule.
