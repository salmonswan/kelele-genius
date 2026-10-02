# People Tab and Reviewers by Category Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: use
> superpowers:subagent-driven-development or superpowers:executing-plans to
> carry this plan out task by task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** An admin gives and removes powers from a People tab, and a
reviewer can open only applications whose main skill is in their list.

**Architecture:** One new field on `users/{uid}`, `reviewCategories`,
replaces the stored `isReviewer` switch. `firestore.rules` checks an
application's `primarySkill` against that list. Powers change only through
one server route, which decides inside a transaction. The decision itself is
a pure function with unit tests, the way `src/lib/apply/creative-role.ts`
is.

**Tech Stack:** Next.js 16 route handlers, Firebase Admin SDK, Firestore
rules, React with TanStack Query, vitest, Playwright scripts against
staging.

**Spec:** `docs/superpowers/specs/2026-10-02-people-tab-design.md`

## Global Constraints

- Read the matching guide in `node_modules/next/dist/docs/` before writing
  any Next code. In this version a dynamic route's `params` is a Promise.
- Local development and every test script point at `kelele-genius-staging`.
  Never repoint at `kelele-genius`.
- Rules are deployed by hand with
  `npx firebase-tools deploy --only firestore:rules,firestore:indexes --project staging`.
  The pipeline never does it.
- Nothing in this plan touches production. Production release is a separate
  step that needs the owner's yes.
- Commit locally after each task. Do not push. A push to `develop` redeploys
  staging and needs the owner's yes.
- No Claude/AI/LLM references in commit messages, and no attribution
  trailers.
- No em dashes or en dashes in any text: code comments, docs, messages.
- Plain language and short sentences in comments, messages and docs.
- Test accounts use `@kelele.test` addresses and are deleted in a `finally`
  block.
- Every refusal has two tests: that it refuses, and that normal use works.
- A form whose stored values are still loading is locked and says so.
- Category names come only from `skillsList` in `src/lib/constants.ts`.
- The stored field is `reviewCategories`. The application's category is
  `primarySkill` on the creator document.

## Review Focus

These are the cases the spec implies and a person is most likely to hit.
Each has a test in the task named.

1. A reviewer who also holds a creator record opens their dashboard. Their
   own record must load even though the reviewer branch of the rule does
   not match it. Task 2, check "owner query still works for a reviewer".
2. A reviewer asks for more categories than they hold, or for none. The
   query must be refused, not return everything. Task 2.
3. Two admins remove each other's admin power at the same moment. One must
   be refused. Task 4, "leaves no admin" and Task 5, the transaction reads
   the admin records.
4. The admin saves powers on a record that uses the old `role: "admin"`
   form. Turning admin off there would do nothing. Task 4.
5. A creator record with no `primarySkill`, or an old skill name. Reviewers
   must not see it and must not break on it. Admins must still see it.
   Task 2 and Task 7.

## File Structure

- `src/types/user.ts`: add `reviewCategories`, work out `isReviewer`.
- `firestore.rules`: category checks.
- `scripts/check-reviewer-rules.mjs`: new, rules check against staging.
- `src/lib/firestore/creators.ts`: `subscribeReviewCreators`.
- `src/hooks/use-creators.ts`: `useReviewCreators`, `enabled` on
  `useAllCreators`.
- `src/lib/people/decide.ts`: new, pure decision. `decide.test.ts` beside it.
- `src/lib/people/server.ts`: new, list and transaction.
- `src/app/api/people/route.ts`: new, GET.
- `src/app/api/people/[uid]/powers/route.ts`: new, PUT.
- `src/lib/auth/verify-request.ts`: neutral refusal message.
- `src/components/admin/people-panel.tsx`: new.
- `src/app/(app)/admin/page.tsx`: third tab, reviewer list.
- `scripts/seed-test-users.mjs`, `scripts/migrate-admin-permissions.mjs`:
  stop writing `isReviewer`.
- `.superpowers/sdd/2026-09-18-creator-invites/reviewer-check.mjs`,
  `permissions-check.mjs`: new field. `people-check.mjs`: new.
- `AGENTS.md`: the powers paragraphs.

---

### Task 1: The user type carries a category list

**Files:**
- Modify: `src/types/user.ts`
- Test: `src/types/user.test.ts`

**Interfaces:**
- Produces: `AppUser.reviewCategories: string[]`. `AppUser.isReviewer` is
  worked out: admin, or a non-empty list. `userToFirestore` no longer
  writes `isReviewer` or any power.

- [ ] **Step 1: Replace the reviewer tests**

In `src/types/user.test.ts`, replace the whole `describe("userFromFirestore"`
block and the `describe("userToFirestore"` block with:

```ts
describe("userFromFirestore", () => {
  it("reads the category list", () => {
    const u = userFromFirestore("uid-1", {
      name: "Tobi",
      email: "tobi@kelele.test",
      role: "creative",
      reviewCategories: ["Photographer", "Illustrator"],
      initials: "TF",
      bookmarks: ["a"],
    });
    expect(u.reviewCategories).toEqual(["Photographer", "Illustrator"]);
    expect(u.isReviewer).toBe(true);
    expect(u.isAdmin).toBe(false);
  });

  it("still honours an old record whose power is its role", () => {
    const u = userFromFirestore("uid-2", { name: "Old Admin", role: "admin" });
    expect(u.isAdmin).toBe(true);
    expect(u.isReviewer).toBe(true);
  });

  it("makes every admin a reviewer, with or without a list", () => {
    const u = userFromFirestore("uid-3", { role: "finder", isAdmin: true });
    expect(u.isReviewer).toBe(true);
    expect(u.reviewCategories).toEqual([]);
  });

  it("does not count the old switch on its own", () => {
    const u = userFromFirestore("uid-4", { role: "creative", isReviewer: true });
    expect(u.isReviewer).toBe(false);
    expect(u.reviewCategories).toEqual([]);
  });

  it("gives an ordinary account neither power", () => {
    const u = userFromFirestore("uid-5", { role: "creative" });
    expect(u.isReviewer).toBe(false);
    expect(u.isAdmin).toBe(false);
  });

  it("ignores a list that is not a list of names", () => {
    const u = userFromFirestore("uid-6", {
      role: "finder",
      isAdmin: "yes",
      reviewCategories: "Photographer",
    });
    expect(u.isAdmin).toBe(false);
    expect(u.reviewCategories).toEqual([]);
    const v = userFromFirestore("uid-6b", { reviewCategories: ["Photographer", 3, ""] });
    expect(v.reviewCategories).toEqual(["Photographer"]);
  });

  it("falls back to finder for an unknown role", () => {
    expect(userFromFirestore("uid-7", { role: "wizard" }).role).toBe("finder");
    expect(userFromFirestore("uid-8", {}).role).toBe("finder");
  });
});

describe("userToFirestore", () => {
  it("writes no power at all", () => {
    const written = userToFirestore({
      name: "Tobi",
      email: "tobi@kelele.test",
      role: "creative",
      isReviewer: true,
      isAdmin: true,
      reviewCategories: ["Photographer"],
      initials: "TF",
      bookmarks: [],
    });
    expect(written).toEqual({
      name: "Tobi",
      email: "tobi@kelele.test",
      role: "creative",
      initials: "TF",
      bookmarks: [],
    });
  });
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `npx vitest run src/types/user.test.ts`
Expected: FAIL. `reviewCategories` is undefined, and `userToFirestore`
still writes `isReviewer` and `isAdmin`.

- [ ] **Step 3: Change the type**

Before removing the powers from `userToFirestore`, find every caller:

Run: `grep -rn "userToFirestore" src --include='*.ts' --include='*.tsx'`

Each caller writes the signed-in person's own record. The rules refuse a
change to one's own powers and accept a write that leaves them out, so
dropping them is safe. If a caller uses `set` without `merge` on an
existing record, change it to `{ merge: true }`, or the write would erase
the powers and the rule would refuse it.

In `src/types/user.ts`, replace the header comment, the interface,
`userFromFirestore`, `userToFirestore` and `guestUser` with:

```ts
// What an account IS ("role") and what it MAY DO ("isAdmin",
// "reviewCategories") are separate. A reviewer holds a list of talent
// categories and may open only applications whose main skill is in it.
// "isReviewer" is worked out, never stored: an admin, or a list that is
// not empty. "admin" is still read as a role for records the migration has
// not moved yet; nothing writes it any more.
export type UserRole = "finder" | "creative" | "admin";

export interface AppUser {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  isReviewer: boolean;
  isAdmin: boolean;
  reviewCategories: string[];
  initials: string;
  bookmarks: string[];
  isGuest?: boolean;
}

function stringList(v: unknown): string[] {
  return Array.isArray(v)
    ? v.filter((x): x is string => typeof x === "string" && x.length > 0)
    : [];
}

export function userFromFirestore(
  uid: string,
  data: Record<string, unknown>,
): AppUser {
  const roleRaw = typeof data.role === "string" ? data.role : "finder";
  const role: UserRole =
    roleRaw === "admin" || roleRaw === "creative" || roleRaw === "finder"
      ? roleRaw
      : "finder";
  // An old record carries its power in the role. Both are read while the two
  // live side by side, so a deploy never locks an admin out.
  const isAdmin = data.isAdmin === true || role === "admin";
  const reviewCategories = stringList(data.reviewCategories);
  return {
    uid,
    name: typeof data.name === "string" ? data.name : "",
    email: typeof data.email === "string" ? data.email : "",
    role,
    isReviewer: isAdmin || reviewCategories.length > 0,
    isAdmin,
    reviewCategories,
    initials: typeof data.initials === "string" ? data.initials : "",
    bookmarks: stringList(data.bookmarks),
  };
}

// Powers are never written from the browser. Only the server route in
// src/lib/people/server.ts writes isAdmin and reviewCategories.
export function userToFirestore(u: Omit<AppUser, "uid" | "isGuest">) {
  return {
    name: u.name,
    email: u.email,
    role: u.role,
    initials: u.initials,
    bookmarks: u.bookmarks,
  };
}

export const guestUser: AppUser = {
  uid: "guest",
  name: "Guest",
  email: "",
  role: "finder",
  isReviewer: false,
  isAdmin: false,
  reviewCategories: [],
  initials: "G",
  bookmarks: [],
  isGuest: true,
};
```

Keep `buildInitials` as it is.

- [ ] **Step 4: Run the tests and the type check**

Run: `npx vitest run src/types/user.test.ts && npx tsc --noEmit`
Expected: tests PASS. `tsc` may name places that build an `AppUser` by hand
without `reviewCategories`. Add `reviewCategories: []` there.

- [ ] **Step 5: Commit**

```bash
git add src/types/user.ts src/types/user.test.ts
git add -u src
git commit -m "Give an account a list of review categories in place of one switch"
```

---

### Task 2: The rules check the category, proven on staging

**Files:**
- Modify: `firestore.rules`
- Create: `scripts/check-reviewer-rules.mjs`

**Interfaces:**
- Produces: rule helpers `reviewsCategory(skill)` and `canReview(id)`. A
  reviewer's list query must be
  `where("primarySkill", "in", <some of their categories>)`.

This task carries the one risk in the spec: a query checked against a list
that the rule looks up. The script is written first and run against the
old rules to watch it fail.

- [ ] **Step 1: Write the check script**

Create `scripts/check-reviewer-rules.mjs`:

```js
// Checks the reviewer-by-category rules against the staging Firestore
// project. There is no emulator in this repo, so the rules are tested where
// they run.
//
// Needs FIREBASE_SERVICE_ACCOUNT_PATH pointing at the STAGING service
// account, and the staging NEXT_PUBLIC_FIREBASE_* values in the environment
// (node --env-file=.env.local). Creates throwaway accounts and records and
// deletes them in a finally block.
import { readFileSync } from "node:fs";
import { initializeApp as initAdmin, cert } from "firebase-admin/app";
import { getAuth as getAdminAuth } from "firebase-admin/auth";
import { getFirestore as getAdminDb } from "firebase-admin/firestore";
import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword, signOut } from "firebase/auth";
import {
  getFirestore, doc, setDoc, getDoc, collection, getDocs, query, where,
} from "firebase/firestore";

const PROJECT = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
if (PROJECT !== "kelele-genius-staging") {
  console.error(`Refusing to run: project is ${PROJECT}, not kelele-genius-staging.`);
  process.exit(2);
}
const sa = JSON.parse(readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT_PATH, "utf-8"));
if (sa.project_id !== "kelele-genius-staging") {
  console.error(`Refusing to run: service account is for ${sa.project_id}.`);
  process.exit(2);
}
initAdmin({ credential: cert(sa) });
const adminAuth = getAdminAuth();
const adminDb = getAdminDb();

const client = initializeApp({
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: PROJECT,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
});
const auth = getAuth(client);
const db = getFirestore(client);

const stamp = Date.now();
const PASSWORD = `rules-check-${stamp}-x`;
const made = { uids: [], creatorIds: [] };
let failures = 0;

function check(name, ok, extra = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  (${extra})`}`);
  if (!ok) failures++;
}

async function attempt(fn) {
  try {
    await fn();
    return "allowed";
  } catch (err) {
    return err?.code === "permission-denied" ? "denied" : `error: ${err?.code ?? err}`;
  }
}

async function expectIt(name, want, fn) {
  const got = await attempt(fn);
  check(name, got === want, `wanted ${want}, got ${got}`);
}

// withRecord false leaves the users document out, for the create checks.
async function makeAccount(label, powers = {}, withRecord = true) {
  const email = `rules-check-${label}-${stamp}@kelele.test`;
  const user = await adminAuth.createUser({ email, password: PASSWORD });
  made.uids.push(user.uid);
  if (withRecord) {
    await adminDb.collection("users").doc(user.uid).set({
      name: label, email, role: "creative", initials: "RC", bookmarks: [], ...powers,
    });
  }
  return { uid: user.uid, email };
}

async function makeCreator(ownerUid, primarySkill) {
  const data = {
    userId: ownerUid, name: `Rules Check ${stamp}`, status: "pending", isPublic: false,
  };
  if (primarySkill) data.primarySkill = primarySkill;
  const ref = await adminDb.collection("creators").add(data);
  made.creatorIds.push(ref.id);
  return ref.id;
}

const creators = collection(db, "creators");
const bySkill = (...skills) => query(creators, where("primarySkill", "in", skills));

try {
  const applicant = await makeAccount("applicant");
  const photo = await makeCreator(applicant.uid, "Photographer");
  const illus = await makeCreator(applicant.uid, "Illustrator");
  const noSkill = await makeCreator(applicant.uid, null);

  const reviewer = await makeAccount("reviewer", { reviewCategories: ["Photographer"] });
  const ownPhoto = await makeCreator(reviewer.uid, "Photographer");
  const bareReviewer = await makeAccount("bare-reviewer", { reviewCategories: ["Photographer"] });
  const ownBare = await makeCreator(bareReviewer.uid, null);
  const emptyList = await makeAccount("empty", { reviewCategories: [] });
  const oldSwitch = await makeAccount("old-switch", { isReviewer: true });
  const admin = await makeAccount("admin", { isAdmin: true });
  const fresh = await makeAccount("fresh", {}, false);
  const fresh2 = await makeAccount("fresh2", {}, false);

  // ── A Photographer reviewer ───────────────────────────────────────
  await signInWithEmailAndPassword(auth, reviewer.email, PASSWORD);
  await expectIt("reviewer reads an application in their category", "allowed",
    () => getDoc(doc(db, "creators", photo)));
  await expectIt("reviewer reads its private answers", "allowed",
    () => getDoc(doc(db, "creators", photo, "application", "current")));
  await expectIt("reviewer reads its review note", "allowed",
    () => getDoc(doc(db, "creators", photo, "review", "current")));
  await expectIt("reviewer writes their own score sheet on it", "allowed",
    () => setDoc(doc(db, "creators", photo, "scores", reviewer.uid), { ready: false }));

  await expectIt("reviewer is refused an application in another category", "denied",
    () => getDoc(doc(db, "creators", illus)));
  await expectIt("reviewer is refused its private answers", "denied",
    () => getDoc(doc(db, "creators", illus, "application", "current")));
  await expectIt("reviewer is refused its review note", "denied",
    () => getDoc(doc(db, "creators", illus, "review", "current")));
  await expectIt("reviewer is refused a score sheet on it", "denied",
    () => setDoc(doc(db, "creators", illus, "scores", reviewer.uid), { ready: false }));
  await expectIt("reviewer is refused an application with no main skill", "denied",
    () => getDoc(doc(db, "creators", noSkill)));

  let listed = [];
  await expectIt("reviewer lists their category", "allowed", async () => {
    listed = (await getDocs(bySkill("Photographer"))).docs.map((d) => d.id);
  });
  check("the list holds the Photographer application", listed.includes(photo));
  check("the list holds nothing from another category", !listed.includes(illus));
  await expectIt("reviewer is refused the whole list", "denied", () => getDocs(creators));
  await expectIt("reviewer is refused a list wider than their categories", "denied",
    () => getDocs(bySkill("Photographer", "Illustrator")));
  await expectIt("reviewer is refused a list of another category", "denied",
    () => getDocs(bySkill("Illustrator")));

  await expectIt("reviewer cannot score their own application", "denied",
    () => setDoc(doc(db, "creators", ownPhoto, "scores", reviewer.uid), { ready: false }));
  await expectIt("reviewer still reads their own record", "allowed",
    () => getDoc(doc(db, "creators", ownPhoto)));
  await expectIt("owner query still works for a reviewer", "allowed",
    () => getDocs(query(creators, where("userId", "==", reviewer.uid))));

  await expectIt("reviewer cannot widen their own list", "denied",
    () => setDoc(doc(db, "users", reviewer.uid),
      { reviewCategories: ["Photographer", "Illustrator"] }, { merge: true }));
  await expectIt("reviewer can still edit their own name", "allowed",
    () => setDoc(doc(db, "users", reviewer.uid), { name: "Renamed" }, { merge: true }));
  await signOut(auth);

  // ── A reviewer whose own record has no main skill ─────────────────
  await signInWithEmailAndPassword(auth, bareReviewer.email, PASSWORD);
  await expectIt("owner query works when the reviewer's own record has no main skill", "allowed",
    () => getDocs(query(creators, where("userId", "==", bareReviewer.uid))));
  await expectIt("that reviewer reads their own record by id", "allowed",
    () => getDoc(doc(db, "creators", ownBare)));
  await signOut(auth);

  // ── An empty list ────────────────────────────────────────────────
  await signInWithEmailAndPassword(auth, emptyList.email, PASSWORD);
  await expectIt("an empty list opens nothing", "denied",
    () => getDoc(doc(db, "creators", photo)));
  await expectIt("an empty list lists nothing", "denied", () => getDocs(bySkill("Photographer")));
  await expectIt("an account cannot give itself a list", "denied",
    () => setDoc(doc(db, "users", emptyList.uid), { reviewCategories: ["Photographer"] }, { merge: true }));
  await signOut(auth);

  // ── The old switch ───────────────────────────────────────────────
  await signInWithEmailAndPassword(auth, oldSwitch.email, PASSWORD);
  await expectIt("the old reviewer switch alone opens nothing", "denied",
    () => getDoc(doc(db, "creators", photo)));
  await signOut(auth);

  // ── A new account ────────────────────────────────────────────────
  await signInWithEmailAndPassword(auth, fresh.email, PASSWORD);
  await expectIt("a new record cannot carry a list", "denied",
    () => setDoc(doc(db, "users", fresh.uid), {
      name: "Fresh", email: fresh.email, role: "finder", initials: "F", bookmarks: [],
      reviewCategories: ["Photographer"],
    }));
  await signOut(auth);
  await signInWithEmailAndPassword(auth, fresh2.email, PASSWORD);
  await expectIt("a new record without powers is accepted", "allowed",
    () => setDoc(doc(db, "users", fresh2.uid), {
      name: "Fresh", email: fresh2.email, role: "finder", initials: "F", bookmarks: [],
    }));
  await signOut(auth);

  // ── An admin ─────────────────────────────────────────────────────
  await signInWithEmailAndPassword(auth, admin.email, PASSWORD);
  await expectIt("admin reads any category", "allowed", () => getDoc(doc(db, "creators", illus)));
  await expectIt("admin reads a record with no main skill", "allowed",
    () => getDoc(doc(db, "creators", noSkill)));
  await expectIt("admin lists everything", "allowed", () => getDocs(creators));
  await signOut(auth);
} finally {
  for (const id of made.creatorIds) {
    await adminDb.recursiveDelete(adminDb.collection("creators").doc(id)).catch(() => {});
  }
  for (const uid of made.uids) {
    await adminDb.collection("users").doc(uid).delete().catch(() => {});
    await adminAuth.deleteUser(uid).catch((e) => console.error(`cleanup: could not delete ${uid}`, e));
  }
  console.log(`Cleaned up ${made.uids.length} accounts and ${made.creatorIds.length} creator records.`);
}

console.log(failures === 0 ? "All reviewer rule checks passed." : `${failures} reviewer rule check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
```

- [ ] **Step 2: Run it against the old rules and see it fail**

Run:
```bash
FIREBASE_SERVICE_ACCOUNT_PATH="$HOME/.config/kelele/service-account-staging.json" \
  node --env-file=.env.local scripts/check-reviewer-rules.mjs
```
Expected: exit 1. The category checks fail, because staging still reads
the old `isReviewer` switch. The script must print its cleanup line.

- [ ] **Step 3: Change the rules**

In `firestore.rules`:

Replace the `isReviewer()` function and its comment with:

```
    // Every admin is a reviewer. A peer reviewer holds a list of talent
    // categories. The old isReviewer switch no longer counts by itself.
    function reviewList() {
      return me().get('reviewCategories', []);
    }

    function isReviewer() {
      return isAdmin() || (isSignedIn() &&
        exists(/databases/$(database)/documents/users/$(request.auth.uid)) &&
        reviewList().size() > 0);
    }

    // A reviewer opens an application only when its main skill is in their
    // list. An admin opens every one.
    function reviewsCategory(skill) {
      return isAdmin() || (isSignedIn() &&
        exists(/databases/$(database)/documents/users/$(request.auth.uid)) &&
        skill in reviewList());
    }

    // The same check for a document under creators/{id}, which has to look
    // the main skill up on its parent.
    function canReview(id) {
      return isAdmin() || (
        exists(/databases/$(database)/documents/creators/$(id)) &&
        reviewsCategory(get(/databases/$(database)/documents/creators/$(id)).data.get('primarySkill', '')));
    }
```

Replace `keepsOwnPowers()` with:

```
    function keepsOwnPowers() {
      return request.resource.data.get('isAdmin', false) == resource.data.get('isAdmin', false)
        && request.resource.data.get('isReviewer', false) == resource.data.get('isReviewer', false)
        && request.resource.data.get('reviewCategories', []) == resource.data.get('reviewCategories', []);
    }
```

In `match /users/{uid}`, add one line to `allow create`, after the
`isReviewer` line:

```
        && request.resource.data.get('reviewCategories', []).size() == 0;
```

(Move the semicolon from the `isReviewer` line to this one.)

In `match /creators/{id}`, change the read rule's first branch and its
comment's last sentence:

```
      // A peer reviewer reads only the applications in their categories,
      // and their list query must name those categories.
      allow read: if reviewsCategory(resource.data.primarySkill)
        || (isSignedIn()
            && resource.data.userId is string
            && resource.data.userId == request.auth.uid)
        || (resource.data.isPublic == true
            && resource.data.status in ['verified', 'verifiedEmerging']);
```

The reviewer branch reads `resource.data.primarySkill` directly, not
through `.get(...)`, so that Firestore can match it to the query's
`where("primarySkill", "in", ...)`.

In `match /review/{doc}`, change `allow read: if isReviewer()` to
`allow read: if canReview(id)`.

In `match /scores/{reviewerUid}`, change both rules:

```
        allow read: if isAdmin()
          || (canReview(id) && reviewerUid == request.auth.uid);
        allow write: if canReview(id)
          && reviewerUid == request.auth.uid
          && !ownApplication(id);
```

In `match /application/{doc}`, change `allow read: if isReviewer()` to
`allow read: if canReview(id)`.

Update the comment above `scores` so it says a peer reviewer reads and
writes their own sheet only on applications in their categories.

- [ ] **Step 4: Deploy to staging**

Run: `npx firebase-tools deploy --only firestore:rules,firestore:indexes --project staging`
Expected: "rules file firestore.rules compiled successfully" and "Deploy
complete!". Staging's seeded reviewers lose access until Task 7 reseeds
them. That is expected.

- [ ] **Step 5: Run the check and see it pass**

Run the command from Step 2.
Expected: every line PASS, the cleanup line, "All reviewer rule checks
passed.", exit 0.

If "reviewer lists their category" is refused while the single-document
reads pass, Firestore will not match an `in` query against a looked-up
list. Use the fallback: in the script, replace `bySkill(...)` in that one
check with `query(creators, where("primarySkill", "==", "Photographer"))`,
confirm it passes, and in Task 3 build the list from one `==` query per
category. The rule does not change. Record which form passed in the commit
message.

If "owner query works when the reviewer's own record has no main skill" is
refused, change the reviewer branch to
`('primarySkill' in resource.data && reviewsCategory(resource.data.primarySkill))`,
redeploy and rerun.

- [ ] **Step 6: Run the invite and application rule checks too**

Run:
```bash
FIREBASE_SERVICE_ACCOUNT_PATH="$HOME/.config/kelele/service-account-staging.json" \
  node --env-file=.env.local scripts/check-invite-rules.mjs
FIREBASE_SERVICE_ACCOUNT_PATH="$HOME/.config/kelele/service-account-staging.json" \
  node --env-file=.env.local scripts/check-application-rules.mjs
```
Expected: both pass. They prove the change did not break applying.

- [ ] **Step 7: Commit**

```bash
git add firestore.rules scripts/check-reviewer-rules.mjs
git commit -m "Let a reviewer open only applications in their categories"
```

---

### Task 3: The review screen lists by category

**Files:**
- Modify: `src/lib/firestore/creators.ts`
- Modify: `src/hooks/use-creators.ts`
- Modify: `src/app/(app)/admin/page.tsx`

**Interfaces:**
- Consumes: `AppUser.reviewCategories` (Task 1), the query shape (Task 2).
- Produces: `subscribeReviewCreators(categories, onNext, onError)`,
  `useReviewCreators(categories, enabled)`, `useAllCreators(enabled = true)`.

- [ ] **Step 1: Add the query**

In `src/lib/firestore/creators.ts`, change the comment above
`PUBLIC_STATUSES` from "Three shapes" to "Four shapes", and add after
`subscribeAllCreators`:

```ts
/**
 * The applications a peer reviewer may open: those whose main skill is in
 * their categories. The rule refuses this query unless it names categories
 * the reviewer holds, so never widen it. An empty list asks for nothing.
 */
export function subscribeReviewCreators(
  categories: readonly string[],
  onNext: (creators: Creator[]) => void,
  onError?: (e: unknown) => void,
): () => void {
  if (categories.length === 0) {
    onNext([]);
    return () => {};
  }
  return onSnapshot(
    query(creatorsCol, where("primarySkill", "in", [...categories])),
    (snap) => onNext(mapSnapshot(snap.docs)),
    (err) => onError?.(err),
  );
}
```

(If Task 2 fell back to `==`, subscribe once per category, keep the latest
result per category in a `Map`, and call `onNext` with all of them joined.
Return a function that calls every unsubscribe.)

- [ ] **Step 2: Add the hook**

In `src/hooks/use-creators.ts`, import `subscribeReviewCreators`, and
replace `useAllCreators` with:

```ts
/** Every creator. Admins only: the rule refuses anyone else. */
export function useAllCreators(enabled = true): Result {
  return useCreatorSubscription(["creators", "all"], subscribeAllCreators, enabled);
}

/** The applications in a peer reviewer's categories. */
export function useReviewCreators(
  categories: readonly string[],
  enabled = true,
): Result {
  const sorted = [...categories].sort();
  return useCreatorSubscription(
    ["creators", "review", ...sorted],
    (onNext, onError) => subscribeReviewCreators(sorted, onNext, onError),
    enabled,
  );
}
```

The subscription's error handler only logs today. Give
`useCreatorSubscription` an error state, so a refused list is shown and not
mistaken for an empty one: add
`const [subError, setSubError] = useState<unknown>(null);`, call
`setSubError(err)` in the error callback and `setSubError(null)` in the
success callback, and return `error: error ?? subError`. Import `useState`.

- [ ] **Step 3: Use it on the review screen**

In `src/app/(app)/admin/page.tsx`:

Import `useReviewCreators` beside `useAllCreators`.

Pass the list down from `AdminPage`:

```tsx
    <AdminBody
      reviewerName={user.name}
      reviewerUid={user.uid}
      isAdmin={user.isAdmin}
      reviewCategories={user.reviewCategories}
    />
```

In `AdminBody`, add `reviewCategories: string[]` to the props, and replace
the `useAllCreators` line with:

```tsx
  // An admin lists everything. A peer reviewer lists only their categories,
  // and the rules refuse the wider query, so only one of these may run.
  const all = useAllCreators(isAdmin);
  const mine = useReviewCreators(reviewCategories, !isAdmin);
  const { creators: allCreators, isLoading, error: listError } = isAdmin ? all : mine;
```

Replace the empty and loading branch of the list (the block that starts
`{isLoading && creators.length === 0 ? (`) so that an error and a
reviewer's empty list both say what they are:

```tsx
        {listError ? (
          <div className="py-12 text-center text-sm text-kelele-red">
            Could not load applications. Refresh the page to try again.
          </div>
        ) : isLoading && creators.length === 0 ? (
          <div className="py-16 flex justify-center">
            <div className="h-8 w-8 border-2 border-kelele-pink border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-kelele-gray-mid">
            {!isAdmin && creators.length === 0
              ? `No applications in your categories yet: ${reviewCategories.join(", ")}.`
              : "No creators match this filter."}
          </div>
        ) : (
```

- [ ] **Step 4: Type check and build**

Run: `npx tsc --noEmit && npm run build`
Expected: both succeed.

- [ ] **Step 5: Commit**

```bash
git add src/lib/firestore/creators.ts src/hooks/use-creators.ts "src/app/(app)/admin/page.tsx"
git commit -m "Show a reviewer only the applications in their categories"
```

---

### Task 4: Deciding a change of powers

**Files:**
- Create: `src/lib/people/decide.ts`
- Test: `src/lib/people/decide.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface PowersChange { isAdmin: boolean; reviewCategories: string[] }
  export type Decision =
    | { ok: true; change: PowersChange }
    | { ok: false; status: 400 | 404 | 409; error: string };
  export function parsePowers(body: unknown, known: readonly string[]): PowersChange | null;
  export function decidePowers(input: {
    callerUid: string;
    targetUid: string;
    target: { role: unknown; isAdmin: unknown } | null;
    adminUids: readonly string[];
    change: PowersChange;
  }): Decision;
  ```
  `adminUids` is every account that is an admin now, in either form.

- [ ] **Step 1: Write the failing tests**

Create `src/lib/people/decide.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { decidePowers, parsePowers } from "./decide";

const KNOWN = ["Photographer", "Illustrator", "Writer"];

describe("parsePowers", () => {
  it("accepts a switch and known categories", () => {
    expect(parsePowers({ isAdmin: false, reviewCategories: ["Writer", "Photographer"] }, KNOWN))
      .toEqual({ isAdmin: false, reviewCategories: ["Photographer", "Writer"] });
  });

  it("removes repeats and keeps the list's own order", () => {
    expect(parsePowers({ isAdmin: true, reviewCategories: ["Writer", "Writer"] }, KNOWN))
      .toEqual({ isAdmin: true, reviewCategories: ["Writer"] });
  });

  it("accepts an empty list", () => {
    expect(parsePowers({ isAdmin: false, reviewCategories: [] }, KNOWN))
      .toEqual({ isAdmin: false, reviewCategories: [] });
  });

  it("refuses a category that is not in the list", () => {
    expect(parsePowers({ isAdmin: false, reviewCategories: ["Juggler"] }, KNOWN)).toBeNull();
  });

  it("refuses a body with a missing or wrong field", () => {
    expect(parsePowers({ reviewCategories: [] }, KNOWN)).toBeNull();
    expect(parsePowers({ isAdmin: "yes", reviewCategories: [] }, KNOWN)).toBeNull();
    expect(parsePowers({ isAdmin: true, reviewCategories: "Writer" }, KNOWN)).toBeNull();
    expect(parsePowers({ isAdmin: true, reviewCategories: [3] }, KNOWN)).toBeNull();
    expect(parsePowers(null, KNOWN)).toBeNull();
  });
});

describe("decidePowers", () => {
  const plain = { role: "creative", isAdmin: false };
  const admin = { role: "finder", isAdmin: true };

  it("lets an admin make someone a reviewer", () => {
    const change = { isAdmin: false, reviewCategories: ["Photographer"] };
    expect(decidePowers({
      callerUid: "a", targetUid: "b", target: plain, adminUids: ["a"], change,
    })).toEqual({ ok: true, change });
  });

  it("lets an admin make someone an admin", () => {
    const change = { isAdmin: true, reviewCategories: [] };
    expect(decidePowers({
      callerUid: "a", targetUid: "b", target: plain, adminUids: ["a"], change,
    })).toEqual({ ok: true, change });
  });

  it("lets an admin remove another admin when one remains", () => {
    const change = { isAdmin: false, reviewCategories: [] };
    expect(decidePowers({
      callerUid: "a", targetUid: "b", target: admin, adminUids: ["a", "b"], change,
    })).toEqual({ ok: true, change });
  });

  it("lets an admin change their own categories", () => {
    const change = { isAdmin: true, reviewCategories: ["Writer"] };
    expect(decidePowers({
      callerUid: "a", targetUid: "a", target: admin, adminUids: ["a"], change,
    })).toEqual({ ok: true, change });
  });

  it("refuses an account that does not exist", () => {
    const d = decidePowers({
      callerUid: "a", targetUid: "b", target: null, adminUids: ["a"],
      change: { isAdmin: false, reviewCategories: [] },
    });
    expect(d).toEqual({ ok: false, status: 404, error: "That account no longer exists." });
  });

  it("refuses removing your own admin power", () => {
    const d = decidePowers({
      callerUid: "a", targetUid: "a", target: admin, adminUids: ["a", "b"],
      change: { isAdmin: false, reviewCategories: [] },
    });
    expect(d).toEqual({
      ok: false, status: 409,
      error: "You cannot remove your own admin power. Ask another admin.",
    });
  });

  it("refuses a change that leaves no admin", () => {
    // The caller's own record lost its power a moment ago, in another
    // request, so the target is the only admin left.
    const d = decidePowers({
      callerUid: "a", targetUid: "b", target: admin, adminUids: ["b"],
      change: { isAdmin: false, reviewCategories: [] },
    });
    expect(d).toEqual({
      ok: false, status: 409,
      error: "This is the last admin. Make someone else an admin first.",
    });
  });

  it("refuses a record that still uses the old admin role", () => {
    const d = decidePowers({
      callerUid: "a", targetUid: "b", target: { role: "admin", isAdmin: undefined },
      adminUids: ["a", "b"], change: { isAdmin: false, reviewCategories: [] },
    });
    expect(d).toEqual({
      ok: false, status: 409,
      error: "This account uses the old admin record. Run the permission migration first.",
    });
  });
});
```

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run src/lib/people/decide.test.ts`
Expected: FAIL, "Cannot find module './decide'" or similar.

- [ ] **Step 3: Write the decision**

Create `src/lib/people/decide.ts`:

```ts
/**
 * Decides whether one admin may change another account's powers.
 *
 * Pure on purpose: no Firebase import, so it is unit tested without an env
 * file. The caller (server.ts) does the reads and the write inside one
 * transaction, and passes in what it read.
 */
export interface PowersChange {
  isAdmin: boolean;
  reviewCategories: string[];
}

export type Decision =
  | { ok: true; change: PowersChange }
  | { ok: false; status: 400 | 404 | 409; error: string };

/**
 * Reads the request body. Null means it is not usable. Both powers are
 * always sent together, so a save can never set one and forget the other.
 * The result is in the order of `known`, with repeats removed.
 */
export function parsePowers(
  body: unknown,
  known: readonly string[],
): PowersChange | null {
  if (typeof body !== "object" || body === null) return null;
  const { isAdmin, reviewCategories } = body as Record<string, unknown>;
  if (typeof isAdmin !== "boolean") return null;
  if (!Array.isArray(reviewCategories)) return null;
  for (const c of reviewCategories) {
    if (typeof c !== "string" || !known.includes(c)) return null;
  }
  return {
    isAdmin,
    reviewCategories: known.filter((k) => reviewCategories.includes(k)),
  };
}

export function decidePowers(input: {
  callerUid: string;
  targetUid: string;
  target: { role: unknown; isAdmin: unknown } | null;
  // Every account that is an admin now, in the new form or the old one.
  adminUids: readonly string[];
  change: PowersChange;
}): Decision {
  const { callerUid, targetUid, target, adminUids, change } = input;
  if (target === null) {
    return { ok: false, status: 404, error: "That account no longer exists." };
  }
  // Turning isAdmin off on an old record would do nothing: the old role
  // would still count. So the screen never edits one.
  if (target.role === "admin") {
    return {
      ok: false,
      status: 409,
      error: "This account uses the old admin record. Run the permission migration first.",
    };
  }
  if (callerUid === targetUid && !change.isAdmin) {
    return {
      ok: false,
      status: 409,
      error: "You cannot remove your own admin power. Ask another admin.",
    };
  }
  const after = new Set(adminUids);
  if (change.isAdmin) after.add(targetUid);
  else after.delete(targetUid);
  if (after.size === 0) {
    return {
      ok: false,
      status: 409,
      error: "This is the last admin. Make someone else an admin first.",
    };
  }
  return { ok: true, change };
}
```

- [ ] **Step 4: Run the tests and see them pass**

Run: `npx vitest run src/lib/people/decide.test.ts`
Expected: PASS, 13 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/people
git commit -m "Decide a change of powers in one place, with its refusals"
```

---

### Task 5: The server routes

**Files:**
- Create: `src/lib/people/server.ts`
- Create: `src/app/api/people/route.ts`
- Create: `src/app/api/people/[uid]/powers/route.ts`
- Modify: `src/lib/auth/verify-request.ts`

**Interfaces:**
- Consumes: `parsePowers`, `decidePowers`, `Decision` (Task 4).
- Produces:
  ```ts
  export interface Person {
    uid: string; name: string; email: string;
    role: "finder" | "creative" | "admin";
    isAdmin: boolean; reviewCategories: string[];
  }
  export async function listPeople(): Promise<Person[]>;
  export async function setPowers(callerUid: string, targetUid: string, change: PowersChange): Promise<Decision>;
  ```
  `GET /api/people` answers `{ people: Person[] }`.
  `PUT /api/people/{uid}/powers` takes `{ isAdmin, reviewCategories }` and
  answers `{ isAdmin, reviewCategories }`, or `{ error }` with 400, 403,
  404, 409 or 500.

- [ ] **Step 1: Read the Next guide for route handlers**

Run: `ls node_modules/next/dist/docs/` and read the route handler guide
found there. Confirm the `params: Promise<...>` form used in
`src/app/api/invites/[id]/cancel/route.ts` is still current.

- [ ] **Step 2: Make the admin refusal fit both uses**

In `src/lib/auth/verify-request.ts`, change the refusal text in
`requireAdmin` from `"Only admins can manage invites."` to
`"Only admins can do this."`, and change the comment's last sentence to:
"A reviewer is deliberately not enough here: invites and powers are admin
matters."

Run: `grep -rn "Only admins can manage invites" src .superpowers scripts`
Expected: no match left. If a test or script expects the old text, change
it to the new one.

- [ ] **Step 3: Write the server file**

Create `src/lib/people/server.ts`:

```ts
import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import { userFromFirestore } from "@/types/user";
import { decidePowers, type Decision, type PowersChange } from "./decide";

export interface Person {
  uid: string;
  name: string;
  email: string;
  role: "finder" | "creative" | "admin";
  isAdmin: boolean;
  reviewCategories: string[];
}

// Every account, in one read. The browser searches and filters. Fine for a
// few thousand accounts; page it before it grows past that.
export async function listPeople(): Promise<Person[]> {
  const snap = await adminDb.collection("users").get();
  return snap.docs
    .map((d) => {
      const u = userFromFirestore(d.id, d.data());
      return {
        uid: u.uid,
        name: u.name,
        email: u.email,
        role: u.role,
        isAdmin: u.isAdmin,
        reviewCategories: u.reviewCategories,
      };
    })
    .sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
}

// Reads the target and every admin record inside the transaction, so two
// admins removing each other at the same moment cannot both succeed: the
// second one's reads are stale and Firestore reruns it.
export async function setPowers(
  callerUid: string,
  targetUid: string,
  change: PowersChange,
): Promise<Decision> {
  const users = adminDb.collection("users");
  return adminDb.runTransaction(async (tx) => {
    const targetRef = users.doc(targetUid);
    const [targetSnap, newAdmins, oldAdmins] = await Promise.all([
      tx.get(targetRef),
      tx.get(users.where("isAdmin", "==", true)),
      tx.get(users.where("role", "==", "admin")),
    ]);
    const adminUids = [
      ...new Set([...newAdmins.docs, ...oldAdmins.docs].map((d) => d.id)),
    ];
    const data = targetSnap.data();
    const decision = decidePowers({
      callerUid,
      targetUid,
      target: targetSnap.exists
        ? { role: data?.role, isAdmin: data?.isAdmin }
        : null,
      adminUids,
      change,
    });
    if (decision.ok) {
      tx.update(targetRef, {
        isAdmin: change.isAdmin,
        reviewCategories: change.reviewCategories,
      });
    }
    return decision;
  });
}
```

- [ ] **Step 4: Write the list route**

Create `src/app/api/people/route.ts`:

```ts
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/verify-request";
import { listPeople } from "@/lib/people/server";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const admin = await requireAdmin(req);
  if ("error" in admin) return admin.error;
  try {
    return NextResponse.json({ people: await listPeople() });
  } catch (err) {
    console.error("[people] list failed", err);
    return NextResponse.json(
      { error: "Could not load accounts. Please try again." },
      { status: 500 },
    );
  }
}
```

- [ ] **Step 5: Write the powers route**

Create `src/app/api/people/[uid]/powers/route.ts`:

```ts
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/verify-request";
import { skillsList } from "@/lib/constants";
import { parsePowers } from "@/lib/people/decide";
import { setPowers } from "@/lib/people/server";

export const runtime = "nodejs";

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ uid: string }> },
) {
  const admin = await requireAdmin(req);
  if ("error" in admin) return admin.error;
  const { uid } = await params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    body = null;
  }
  const change = parsePowers(body, skillsList);
  if (!change) {
    return NextResponse.json(
      { error: "Send the admin switch and a list of known categories." },
      { status: 400 },
    );
  }

  try {
    const decision = await setPowers(admin.uid, uid, change);
    if (!decision.ok) {
      console.warn(`[people] refused caller=${admin.uid} target=${uid} status=${decision.status}`);
      return NextResponse.json({ error: decision.error }, { status: decision.status });
    }
    // No name or email in the log, only ids and the new values.
    console.log(
      `[people] powers set caller=${admin.uid} target=${uid} isAdmin=${change.isAdmin} categories=${JSON.stringify(change.reviewCategories)}`,
    );
    return NextResponse.json(decision.change);
  } catch (err) {
    console.error(`[people] set failed caller=${admin.uid} target=${uid}`, err);
    return NextResponse.json(
      { error: "Could not save the change. Please try again." },
      { status: 500 },
    );
  }
}
```

- [ ] **Step 6: Type check, test and build**

Run: `npx tsc --noEmit && npx vitest run && npm run build`
Expected: all succeed. The build output lists `/api/people` and
`/api/people/[uid]/powers` as dynamic routes.

- [ ] **Step 7: Commit**

```bash
git add src/lib/people/server.ts src/app/api/people src/lib/auth/verify-request.ts
git commit -m "Add the server routes that list accounts and set powers"
```

---

### Task 6: The People tab

**Files:**
- Create: `src/components/admin/people-panel.tsx`
- Modify: `src/app/(app)/admin/page.tsx`

**Interfaces:**
- Consumes: `GET /api/people`, `PUT /api/people/{uid}/powers`, `Person`
  (Task 5).
- Produces: `<PeoplePanel currentUid={string} />`.

- [ ] **Step 1: Write the panel**

Create `src/components/admin/people-panel.tsx`:

```tsx
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { auth } from "@/lib/firebase/client";
import { skillsList } from "@/lib/constants";
import { FieldLabel } from "@/components/ui/field-label";

interface Person {
  uid: string;
  name: string;
  email: string;
  role: string;
  isAdmin: boolean;
  reviewCategories: string[];
}

type Filter = "everyone" | "admins" | "reviewers" | "none";

const FILTERS: [Filter, string][] = [
  ["everyone", "Everyone"],
  ["admins", "Admins"],
  ["reviewers", "Reviewers"],
  ["none", "No powers"],
];

async function callPeopleApi(path: string, method: "GET" | "PUT", body?: unknown) {
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) throw new Error("Your session has expired. Sign in again.");
  const res = await fetch(path, {
    method,
    headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`[people] ${method} ${path} failed ${res.status}`, data);
    throw new Error(typeof data.error === "string" ? data.error : `Request failed (${res.status}).`);
  }
  return data;
}

function matches(p: Person, filter: Filter, needle: string): boolean {
  if (filter === "admins" && !p.isAdmin) return false;
  if (filter === "reviewers" && p.reviewCategories.length === 0) return false;
  if (filter === "none" && (p.isAdmin || p.reviewCategories.length > 0)) return false;
  if (!needle) return true;
  return `${p.name} ${p.email}`.toLowerCase().includes(needle);
}

export function PeoplePanel({ currentUid }: { currentUid: string }) {
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("everyone");
  const [editingUid, setEditingUid] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await callPeopleApi("/api/people", "GET");
      setPeople(Array.isArray(data.people) ? data.people : []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load accounts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return people.filter((p) => matches(p, filter, needle));
  }, [people, filter, search]);

  function saved(uid: string, change: { isAdmin: boolean; reviewCategories: string[] }) {
    setPeople((prev) => prev.map((p) => (p.uid === uid ? { ...p, ...change } : p)));
    setEditingUid(null);
  }

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full max-w-[360px]">
          <FieldLabel htmlFor="people-search">Search by name or email</FieldLabel>
          <input
            id="people-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="name or email"
            className="mt-1.5 w-full rounded-[10px] border border-kelele-gray-border px-3 py-2.5 text-sm"
          />
        </div>
        <div className="flex gap-2" role="group" aria-label="Filter accounts">
          {FILTERS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={
                "px-3.5 py-1.5 rounded-full border text-[13px] font-semibold transition-colors " +
                (filter === value
                  ? "bg-kelele-dark border-kelele-dark text-white"
                  : "bg-white border-kelele-gray-border text-kelele-dark hover:bg-kelele-gray-light")
              }
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 bg-white rounded-xl border border-kelele-gray-border overflow-hidden">
        {loading ? (
          <div className="py-16 flex flex-col items-center gap-3 text-sm text-kelele-gray-mid">
            <div className="h-8 w-8 border-2 border-kelele-pink border-t-transparent rounded-full animate-spin" />
            Loading accounts
          </div>
        ) : loadError ? (
          <div className="py-12 text-center text-sm text-kelele-red">
            <p>{loadError}</p>
            <button type="button" onClick={() => void load()} className="mt-3 font-semibold underline">
              Try again
            </button>
          </div>
        ) : shown.length === 0 ? (
          <div className="py-12 text-center text-sm text-kelele-gray-mid">
            No accounts match.
          </div>
        ) : (
          shown.map((p, i) => (
            <div key={p.uid} className={i > 0 ? "border-t border-kelele-gray-border" : ""}>
              <div className="flex flex-wrap items-center gap-3 px-5 py-4">
                <div className="flex-1 min-w-[200px]">
                  <div className="text-sm font-semibold text-kelele-dark">
                    {p.name || "(no name)"}
                    {p.uid === currentUid && (
                      <span className="ml-2 text-xs font-normal text-kelele-gray-mid">you</span>
                    )}
                  </div>
                  <div className="text-xs text-kelele-gray-mid">{p.email}</div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {p.isAdmin && (
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-kelele-pink-glow text-kelele-pink-dark">
                      Admin
                    </span>
                  )}
                  {p.reviewCategories.map((c) => (
                    <span
                      key={c}
                      className="px-2.5 py-1 rounded-full text-xs font-semibold bg-kelele-green-glow text-kelele-green"
                    >
                      {c}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setEditingUid(editingUid === p.uid ? null : p.uid)}
                  aria-expanded={editingUid === p.uid}
                  className="text-sm font-semibold text-kelele-pink hover:underline"
                >
                  {editingUid === p.uid ? "Close" : "Edit"}
                </button>
              </div>
              {editingUid === p.uid && (
                <PowersForm
                  person={p}
                  isSelf={p.uid === currentUid}
                  onSaved={(change) => saved(p.uid, change)}
                />
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function PowersForm({
  person,
  isSelf,
  onSaved,
}: {
  person: Person;
  isSelf: boolean;
  onSaved: (change: { isAdmin: boolean; reviewCategories: string[] }) => void;
}) {
  const [isAdmin, setIsAdmin] = useState(person.isAdmin);
  const [categories, setCategories] = useState<string[]>(person.reviewCategories);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const oldForm = person.role === "admin";

  function toggle(c: string) {
    setCategories((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const change = await callPeopleApi(`/api/people/${person.uid}/powers`, "PUT", {
        isAdmin,
        reviewCategories: categories,
      });
      toast.success(`Saved powers for ${person.name || person.email}.`);
      onSaved(change);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the change.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="px-5 pb-5">
      <fieldset disabled={saving || oldForm} className="rounded-lg bg-kelele-gray-light p-4">
        <legend className="sr-only">Powers for {person.name || person.email}</legend>
        {oldForm && (
          <p className="mb-3 text-sm text-kelele-red">
            This account uses the old admin record. Run the permission migration first.
          </p>
        )}
        <label className="flex items-center gap-2 text-sm font-semibold text-kelele-dark">
          <input
            type="checkbox"
            checked={isAdmin}
            disabled={isSelf}
            onChange={(e) => setIsAdmin(e.target.checked)}
          />
          Admin
        </label>
        {isSelf && (
          <p className="mt-1 text-xs text-kelele-gray-mid">
            You cannot remove your own admin power. Ask another admin.
          </p>
        )}
        <p className="mt-4 text-sm font-semibold text-kelele-dark">Reviews these categories</p>
        {isAdmin && (
          <p className="mt-1 text-xs text-kelele-gray-mid">
            An admin can open every category. The ticks are kept in case the admin power is removed later.
          </p>
        )}
        <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1.5 sm:grid-cols-3">
          {skillsList.map((c) => (
            <label key={c} className="flex items-center gap-2 text-sm text-kelele-dark">
              <input type="checkbox" checked={categories.includes(c)} onChange={() => toggle(c)} />
              {c}
            </label>
          ))}
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm text-kelele-red">
            {error}
          </p>
        )}
        <button
          type="submit"
          className="mt-4 px-4 py-2.5 rounded-[10px] bg-kelele-pink text-white font-semibold text-sm hover:bg-kelele-pink-dark disabled:opacity-60 flex items-center gap-2"
        >
          {saving && <Loader2 size={16} className="animate-spin" />}
          Save
        </button>
      </fieldset>
    </form>
  );
}
```

Before keeping this, check that the class names it borrows exist: run
`grep -rn "kelele-pink-glow\|kelele-green-glow\|kelele-red\|sr-only" src/app/globals.css src/components/admin/invites-panel.tsx | head`.
Use whatever the Invites panel uses where one is missing.

- [ ] **Step 2: Add the tab**

In `src/app/(app)/admin/page.tsx`:

Import the panel: `import { PeoplePanel } from "@/components/admin/people-panel";`

Change the tab state and the tab list:

```tsx
  const [tab, setTab] = useState<"applications" | "invites" | "people">("applications");
```

```tsx
        {(["applications", "invites", "people"] as const).map((t) => (
```

```tsx
            {t === "applications" ? "Applications" : t === "invites" ? "Invites" : "People"}
```

Change the header line for admins to
`"Manage creator applications, invites and people"`.

Replace the final branch that renders `<InvitesPanel />`:

```tsx
      ) : tab === "invites" ? (
        <div className="mt-6">
          <InvitesPanel />
        </div>
      ) : (
        <div className="mt-6">
          <PeoplePanel currentUid={reviewerUid} />
        </div>
      )}
```

The tab row is already inside `{isAdmin && ...}`, and the first branch is
`tab === "applications" || !isAdmin`, so a reviewer who is not an admin can
never reach the People panel.

- [ ] **Step 3: Type check, lint and build**

Run: `npx tsc --noEmit && npm run lint && npm run build`
Expected: all succeed.

- [ ] **Step 4: Look at it**

Start the app against staging: `npm run dev -- --port 3999`. Sign in as a
staging admin, open `/admin`, click People. Take a screenshot at 1400 wide
and at 390 wide. Check by eye: the tab reads as part of the same screen as
Invites, every input has a visible label, the edit form opens under its
row, and nothing overflows at 390.

- [ ] **Step 5: Commit**

```bash
git add src/components/admin/people-panel.tsx "src/app/(app)/admin/page.tsx"
git commit -m "Add the People tab, where an admin gives and removes powers"
```

---

### Task 7: Scripts, and the browser walk on staging

**Files:**
- Modify: `scripts/seed-test-users.mjs`
- Modify: `scripts/migrate-admin-permissions.mjs`
- Modify: `.superpowers/sdd/2026-09-18-creator-invites/reviewer-check.mjs`
- Modify: `.superpowers/sdd/2026-09-18-creator-invites/permissions-check.mjs`
- Create: `.superpowers/sdd/2026-09-18-creator-invites/people-check.mjs`

The `.superpowers` files are git-ignored. They are changed and run, not
committed.

- [ ] **Step 1: Stop the seed and the migration writing the old switch**

In `scripts/seed-test-users.mjs`, remove the line `isReviewer: isAdmin,`
and change the comment above it to end "carries isAdmin beside it."

In `scripts/migrate-admin-permissions.mjs`:
- change the header comment's first paragraph to say every user with role
  "admin" gets `isAdmin`, and their role becomes "creative" or "finder";
- change the patch to `const patch = { role, isAdmin: true };`
- change the log line to end `isAdmin set`;
- delete the whole second loop (the block that starts
  `// Anyone already carrying isAdmin must carry isReviewer too`), since an
  admin needs no reviewer field.

Run a dry run against staging to prove it still works:
```bash
FIREBASE_SERVICE_ACCOUNT_PATH="$HOME/.config/kelele/service-account-staging.json" \
  node scripts/migrate-admin-permissions.mjs --project kelele-genius-staging
```
Expected: a count line and "Dry run." with nothing written.

- [ ] **Step 2: Count records the new rule hands to admins only**

Run, against staging (the same command with the production key and
project id is for the release step, not now):
```bash
FIREBASE_SERVICE_ACCOUNT_PATH="$HOME/.config/kelele/service-account-staging.json" node -e '
const { readFileSync } = require("node:fs");
const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const sa = JSON.parse(readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT_PATH, "utf8"));
initializeApp({ credential: cert(sa) });
const known = ["Photographer", "Cinematographer", "Video Editor", "2D Animator",
  "3D Artist", "Motion Designer", "Graphic Designer", "Illustrator", "Set Designer",
  "Audio Producer", "Director", "Film Producer", "Writer", "AI Visual Creator",
  "Content Creator", "Actor"];
getFirestore().collection("creators").get().then((s) => {
  const odd = s.docs.filter((d) => !known.includes(d.data().primarySkill));
  console.log(sa.project_id, "creators:", s.size, "with no known main skill:", odd.length);
  for (const d of odd) console.log(" ", d.id, JSON.stringify(d.data().primarySkill));
});'
```
The list is `skillsList` from `src/lib/constants.ts`, copied on 2026-10-02.
Check it still matches before running. Expected: a count. Report the
number. These records open for admins only.

- [ ] **Step 3: Move the two staging scripts to the new field**

In both `reviewer-check.mjs` and `permissions-check.mjs`:
- in `makeCreator`, add `primarySkill: "Photographer", skills: ["Photographer"],`
  to the record;
- replace `isReviewer: true, isAdmin: false` with
  `reviewCategories: ["Photographer"], isAdmin: false`;
- replace `isReviewer: true, isAdmin: true` with `isAdmin: true`;
- replace `isReviewer: false, isAdmin: false` with `isAdmin: false`.

In `prod-apply-walk.mjs`, change the "holds no powers" check to
`!user.isAdmin && !(user.reviewCategories ?? []).length`.

- [ ] **Step 4: Write the People walk**

Create `.superpowers/sdd/2026-09-18-creator-invites/people-check.mjs`. Copy
the first 75 lines of `reviewer-check.mjs` (the imports, the staging
guards, `check`, `visible`, `signedInPage`) and change `DIR` to
`${HERE}people/`. Then:

```js
const stamp = Date.now();
const people = {
  admin: { email: `e2e-people-admin-${stamp}@kelele.test`, name: `People Admin ${stamp}` },
  second: { email: `e2e-people-second-${stamp}@kelele.test`, name: `Second Admin ${stamp}` },
  target: { email: `e2e-people-target-${stamp}@kelele.test`, name: `Becoming Reviewer ${stamp}` },
  photoApp: { email: `e2e-people-photo-${stamp}@kelele.test`, name: `Photo Applicant ${stamp}` },
  illusApp: { email: `e2e-people-illus-${stamp}@kelele.test`, name: `Illus Applicant ${stamp}` },
};
let creatorIds = [], browser = null;

async function makeAccount(who, extra) {
  who.uid = (await auth.createUser({ email: who.email })).uid;
  await db.collection("users").doc(who.uid).set({
    name: who.name, email: who.email, role: "creative", initials: "PE", bookmarks: [], ...extra,
  });
}
async function makeCreator(uid, name, skill) {
  const ref = await db.collection("creators").add({
    userId: uid, name, initials: "PE", email: `${uid}@kelele.test`,
    mainSkill: { discipline: skill, specifications: [], yearsOfExperience: 6 },
    primarySkill: skill, skills: [skill],
    sideSkills: [], specialties: [], software: [], priceRange: "mid",
    bio: `${name} applies.`, location: "Kampala", phone: "+256700000000",
    status: "pending", isPublic: false, featured: false,
    portfolio: [], gallery: [], projects: [], featuredVideoUrls: [],
  });
  creatorIds.push(ref.id);
}
const api = (idToken, path, method, body) =>
  fetch(`${BASE}${path}`, {
    method,
    headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
const rowFor = (p, name) => p.locator("div").filter({ hasText: name }).filter({ has: p.getByRole("button", { name: /^(Edit|Close)$/ }) }).last();

try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  await makeAccount(people.admin, { isAdmin: true });
  await makeAccount(people.second, { isAdmin: true });
  await makeAccount(people.target, {});
  await makeAccount(people.photoApp, {});
  await makeAccount(people.illusApp, {});
  await makeCreator(people.photoApp.uid, people.photoApp.name, "Photographer");
  await makeCreator(people.illusApp.uid, people.illusApp.name, "Illustrator");

  // ── The admin promotes someone from the People tab ───────────────
  const { p: a, idToken: adminToken } = await signedInPage(people.admin.uid, people.admin.email, people.admin.name);
  await a.goto(`${BASE}/admin`);
  await a.getByRole("tab", { name: "People" }).click();
  await a.getByLabel("Search by name or email").fill(String(stamp));
  check("the search finds the test accounts",
    await a.getByText(people.target.name).waitFor({ timeout: 25000 }).then(() => true, () => false));
  await a.getByRole("button", { name: "Reviewers" }).click();
  check("the Reviewers filter hides an account with no power",
    (await a.getByText(people.target.name).count()) === 0);
  await a.getByRole("button", { name: "Admins" }).click();
  check("the Admins filter shows an admin", await visible(a.getByText(people.second.name)));
  await a.getByRole("button", { name: "No powers" }).click();
  check("the No powers filter shows the account", await visible(a.getByText(people.target.name)));
  await a.getByRole("button", { name: "Everyone" }).click();

  await rowFor(a, people.target.name).getByRole("button", { name: "Edit" }).click();
  await a.getByLabel("Photographer", { exact: true }).check();
  await a.getByRole("button", { name: "Save" }).click();
  check("saving shows the category badge on the row",
    await rowFor(a, people.target.name).getByText("Photographer").waitFor({ timeout: 15000 }).then(() => true, () => false));
  const stored = (await db.collection("users").doc(people.target.uid).get()).data();
  check("the list is stored", JSON.stringify(stored.reviewCategories) === '["Photographer"]');
  check("no admin power was given by the way", stored.isAdmin === false);
  await a.screenshot({ path: `${DIR}1-promoted.png`, fullPage: true });

  // Your own row: the switch is locked, and the server refuses as well.
  await rowFor(a, people.admin.name).getByRole("button", { name: "Edit" }).click();
  check("your own admin switch is locked", await a.getByLabel("Admin", { exact: true }).isDisabled());
  const self = await api(adminToken, `/api/people/${people.admin.uid}/powers`, "PUT",
    { isAdmin: false, reviewCategories: [] });
  check("the server refuses removing your own admin power", self.status === 409, `got ${self.status}`);
  const bad = await api(adminToken, `/api/people/${people.target.uid}/powers`, "PUT",
    { isAdmin: false, reviewCategories: ["Juggler"] });
  check("the server refuses an unknown category", bad.status === 400, `got ${bad.status}`);
  const gone = await api(adminToken, `/api/people/no-such-uid-${stamp}/powers`, "PUT",
    { isAdmin: false, reviewCategories: [] });
  check("the server refuses an account that does not exist", gone.status === 404, `got ${gone.status}`);
  const other = await api(adminToken, `/api/people/${people.second.uid}/powers`, "PUT",
    { isAdmin: false, reviewCategories: [] });
  check("an admin can remove another admin", other.status === 200, `got ${other.status}`);

  // ── The new reviewer sees only their category ────────────────────
  const { p: r, idToken: reviewerToken } = await signedInPage(people.target.uid, people.target.email, people.target.name);
  await r.goto(`${BASE}/admin`);
  check("the new reviewer gets the review screen",
    await r.getByText("Review Panel").waitFor({ timeout: 25000 }).then(() => true, () => false));
  check("they see the Photographer application",
    await r.getByText(people.photoApp.name).waitFor({ timeout: 25000 }).then(() => true, () => false));
  check("they do not see the Illustrator application",
    (await r.getByText(people.illusApp.name).count()) === 0);
  check("they have no People tab", (await r.getByRole("tab", { name: "People" }).count()) === 0);
  const list = await api(reviewerToken, "/api/people", "GET");
  check("a reviewer is refused the list of accounts", list.status === 403, `got ${list.status}`);
  const grab = await api(reviewerToken, `/api/people/${people.target.uid}/powers`, "PUT",
    { isAdmin: true, reviewCategories: [] });
  check("a reviewer cannot make themselves an admin", grab.status === 403, `got ${grab.status}`);
  await r.screenshot({ path: `${DIR}2-reviewer.png`, fullPage: true });

  // ── The admin removes the power, and the screen goes ─────────────
  const off = await api(adminToken, `/api/people/${people.target.uid}/powers`, "PUT",
    { isAdmin: false, reviewCategories: [] });
  check("the admin removes the power", off.status === 200, `got ${off.status}`);
  await r.goto(`${BASE}/admin`);
  await r.waitForURL((u) => !u.pathname.startsWith("/admin"), { timeout: 25000 }).catch(() => {});
  check("the former reviewer is sent away from the review screen",
    !new URL(r.url()).pathname.startsWith("/admin"));
} finally {
  if (browser) await browser.close();
  for (const id of creatorIds) await db.recursiveDelete(db.collection("creators").doc(id)).catch(() => {});
  for (const who of Object.values(people)) {
    if (!who.uid) continue;
    await db.collection("users").doc(who.uid).delete().catch(() => {});
    await auth.deleteUser(who.uid).catch((e) => console.error(`cleanup: ${who.uid}`, e));
  }
  console.log("Cleaned up the accounts and their records.");
}
console.log(failures === 0 ? "All people checks passed." : `${failures} people check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
```

- [ ] **Step 5: Run all three against a local server on staging data**

Start the app in one terminal: `npm run build && npx next start --port 3999`.

Run, one after another:
```bash
cd .superpowers/sdd/2026-09-18-creator-invites
for s in people-check reviewer-check permissions-check; do
  FIREBASE_SERVICE_ACCOUNT_PATH="$HOME/.config/kelele/service-account-staging.json" \
  CHROME_BIN=/usr/bin/google-chrome node --env-file=../../../.env.local $s.mjs || echo "$s FAILED"
done
```
Expected: each ends "All ... checks passed." and prints its cleanup line.
Look at `people/1-promoted.png` and `people/2-reviewer.png`.

If `reviewer-check.mjs` fails on a line that assumed a reviewer sees every
application, change that line to match the new rule (same category only),
not the rule.

- [ ] **Step 6: Run the whole unit suite**

Run: `npx vitest run && npx tsc --noEmit && npm run lint`
Expected: all pass.

- [ ] **Step 7: Commit**

```bash
git add scripts/seed-test-users.mjs scripts/migrate-admin-permissions.mjs
git commit -m "Stop the seed and the migration writing the old reviewer switch"
```

---

### Task 8: Documents

**Files:**
- Modify: `AGENTS.md`
- Create: `docs/superpowers/reports/2026-10-02-people-tab-test.md`

- [ ] **Step 1: Correct `AGENTS.md`**

In the "Creator data" section:

- Replace the sentence "Reviewer notes live at
  `creators/{id}/review/current`, admin only." with: "Reviewer notes live
  at `creators/{id}/review/current`. Only an admin writes them. Admins, a
  reviewer of that category, and the applicant they are about can read
  them."
- In the paragraph that starts "What an account IS and what it MAY DO",
  replace the sentence about `isReviewer` with: "`reviewCategories` is a
  list of talent categories. A reviewer may open and score only
  applications whose `primarySkill` is in it. `isReviewer` is no longer
  stored: it is worked out, an admin or a non-empty list." Add: "Powers
  are changed only through `PUT /api/people/{uid}/powers`, from the People
  tab. It refuses removing your own admin power, removing the last admin,
  and editing a record that still uses the old `role: admin` form."
- In the paragraph that starts "A reviewer scores, an admin decides",
  change "A peer reviewer reads every application" to "A peer reviewer
  reads the applications in their categories".
- Add one paragraph: "A reviewer's list query must name their categories:
  `subscribeReviewCreators` asks for `primarySkill in <their list>`, and
  the rule refuses anything wider. That makes four query shapes in
  `src/lib/firestore/creators.ts`, not three. An application whose
  `primarySkill` is missing, old or dropped matches no category, so only
  admins can open it. `scripts/check-reviewer-rules.mjs` checks all of
  this against staging and refuses any other project."

Also correct the "Environments" section's first sentence, which still says
both environments run on the shared Contabo host. Staging has run on Azure
since 2026-09-25 and production since 2026-10-02.

- [ ] **Step 2: Write the test report**

Create `docs/superpowers/reports/2026-10-02-people-tab-test.md` with four
short sections, filled from what was actually run: "Tested" (each script
and its pass count), "Not tested" (production, a phone, accessibility
tools, more than a few thousand accounts, and anything else skipped),
"Defects found", and "Records only admins can open" (the count from Task
7 Step 2).

- [ ] **Step 3: Check for dashes and commit**

Run: `grep -nP "[\x{2013}\x{2014}]" AGENTS.md docs/superpowers/reports/2026-10-02-people-tab-test.md`
Expected: no output from lines this task wrote.

```bash
git add AGENTS.md docs/superpowers/reports/2026-10-02-people-tab-test.md
git commit -m "Record how reviewers by category work, and what was tested"
```

---

## After the plan: release

Not part of the tasks. Each line needs the owner's yes.

1. Push `develop`. Staging redeploys. Rerun the three browser scripts with
   `BASE=https://genius-staging.fikia.app`.
2. Production: run `scripts/migrate-admin-permissions.mjs` as a dry run,
   show the output, then `--apply`.
3. Production: count the records with no known main skill (Task 7 Step 2,
   production key).
4. Production: deploy the rules, then merge to `main` for the app.
5. Production: open the People tab as an admin and make one real reviewer.
