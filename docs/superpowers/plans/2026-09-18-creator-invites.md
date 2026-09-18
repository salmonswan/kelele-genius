# Invite-only Creator Applications Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Only people an admin has invited can apply to be listed as a creator, and the site emails the invites through Azure.

**Architecture:** An invite is a Firestore document keyed by the SHA-256 of its code. Using a code runs one server transaction that marks the invite used and writes `applyGrants/{uid}`. The Firestore create rule on `creators` requires that grant, so the block holds even against direct database writes. The application form itself is unchanged. A new code screen sits in front of it.

**Tech Stack:** Next.js 16.2.4 (route params and `searchParams` are Promises), Firebase client and Admin SDK, Firestore rules, `@azure/communication-email`, Directus 11 via `scripts/cms-schema.mjs`, vitest.

**Spec:** `docs/superpowers/specs/2026-09-18-creator-invites-design.md`

## Global Constraints

- Work on `develop`. Nothing reaches `main` until it has run on staging and the user says ship.
- Local development and every test in this plan use the `kelele-genius-staging` Firebase project and the staging CMS. Never production.
- Never store test data in production. Never send a test invite on production.
- Secrets live in `pass`. Never echo one, never pass one as a command-line argument, never commit one. Print a length to show it loaded.
- The invite code is never logged, never stored, and never returned by any route except the one response that creates it.
- No em or en dashes in code, comments, copy, docs or commit messages. No Claude, AI or LLM references or attribution trailers in commits.
- Plain language, short sentences, in UI copy and comments alike.
- Shared server: reload nginx, never restart it. Never prune Docker volumes or networks.
- Every network call logs its failure and shows the user a message. No silent no-ops.
- `npm run build` and `npm test` both pass before any push. vitest does not type check, so the build is the type check.
- Firestore rules are deployed with `npx firebase-tools deploy --only firestore:rules --project <staging|prod>`, never by the pipeline.
- On production the app deploys BEFORE the new rules. Rules first would refuse uninvited applications with a raw Firestore error, because the code screen would not exist yet.

## File Map

Create:
- `src/lib/invites/code.ts`: alphabet, normalise and format. Pure, safe in the browser.
- `src/lib/invites/hash.ts`: make and hash codes. Uses `node:crypto`, server only.
- `src/lib/invites/error-response.ts`: shared error response for the admin routes.
- `src/lib/invites/decide.ts`: the redeem decision and the display state. Pure.
- `src/lib/invites/allowlist.ts`: staging email allow list. Pure.
- `src/lib/invites/email-content.ts`: subject, text and HTML of the invite email. Pure.
- `src/lib/invites/code.test.ts`, `decide.test.ts`, `allowlist.test.ts`, `email-content.test.ts`
- `src/lib/invites/server.ts`: Firestore reads, writes and transactions. Server only.
- `src/lib/invites/send-email.ts`: the Azure call. Server only.
- `src/lib/auth/verify-request.ts`: token check and admin check for route handlers.
- `src/app/api/invites/route.ts`: POST send.
- `src/app/api/invites/redeem/route.ts`: POST use a code.
- `src/app/api/invites/grant/route.ts`: GET does this account have a grant.
- `src/app/api/invites/[id]/cancel/route.ts`
- `src/app/api/invites/[id]/resend/route.ts`
- `src/components/admin/invites-panel.tsx`: the admin Invites tab.
- `src/components/apply/invite-code-step.tsx`: the code screen.
- `src/components/apply/invite-only-note.tsx`: the "joining is by invite" note.
- `src/cms/site-settings.ts`: reads `creator_contact_email`.
- `scripts/check-invite-rules.mjs`: rules check against staging.

Modify:
- `firestore.rules`: `invites`, `applyGrants`, and the creator create condition.
- `scripts/cms-schema.mjs`: the `site_settings` singleton.
- `src/cms/tags.ts`, `src/cms/tags.test.ts`, `src/cms/fetch.ts`
- `src/app/(app)/admin/page.tsx`: tab switch.
- `src/components/apply/wizard.tsx`: code gate, and `next=` on the sign-in links.
- `src/app/apply/page.tsx`: pass the code and the contact address.
- `src/app/login/page.tsx`, `src/app/signup/page.tsx`, `src/components/auth/auth-screen.tsx`, `src/components/auth/finder-auth-card.tsx`, `src/components/auth/creator-landing-card.tsx`
- `AGENTS.md`: the invite rules.
- `package.json`, `package-lock.json`: `@azure/communication-email`.

---

### Task 1: Code, decision and allow-list helpers

**Files:**
- Create: `src/lib/invites/code.ts`, `src/lib/invites/hash.ts`, `src/lib/invites/decide.ts`, `src/lib/invites/allowlist.ts`
- Test: `src/lib/invites/code.test.ts`, `src/lib/invites/decide.test.ts`, `src/lib/invites/allowlist.test.ts`

**Interfaces:**
- Produces:
  - `INVITE_ALPHABET: string`, `INVITE_CODE_LENGTH = 8`, `INVITE_LIFETIME_DAYS = 30`
  - From `code.ts` (browser safe): `normaliseInviteCode(input: string): string` uppercases and strips everything outside the alphabet. `formatInviteCode(code: string): string` returns `XXXX-XXXX`.
  - From `hash.ts` (server only): `generateInviteCode(randomInt?: (max: number) => number): string` returns 8 raw characters, no dash. `hashInviteCode(normalised: string): string` returns lowercase hex SHA-256.
  - `type InviteStatus = "waiting" | "used" | "cancelled"`
  - `interface InviteRecord { status: InviteStatus; expiresAt: Date }`
  - `type RedeemDecision = { kind: "grant" } | { kind: "already-granted" } | { kind: "refuse"; reason: "unknown" | "used" | "cancelled" | "expired" }`
  - `decideRedeem(invite: InviteRecord | null, hasGrant: boolean, now: Date): RedeemDecision`
  - `type InviteDisplayState = "waiting" | "used" | "cancelled" | "expired"`
  - `displayState(invite: InviteRecord, now: Date): InviteDisplayState`
  - `REFUSAL_MESSAGES: Record<"unknown" | "used" | "cancelled" | "expired" | "rate-limited", string>`
  - `isEmailAllowed(email: string, allowlistRaw: string | undefined): boolean`

- [ ] **Step 1: Write the failing tests**

`src/lib/invites/code.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { INVITE_ALPHABET, formatInviteCode, normaliseInviteCode } from "./code";
import { generateInviteCode, hashInviteCode } from "./hash";

describe("generateInviteCode", () => {
  it("makes 8 characters from the alphabet", () => {
    for (let i = 0; i < 200; i++) {
      const code = generateInviteCode();
      expect(code).toHaveLength(8);
      for (const ch of code) expect(INVITE_ALPHABET).toContain(ch);
    }
  });

  it("leaves out look-alike characters", () => {
    for (const ch of ["0", "O", "1", "I", "L"]) {
      expect(INVITE_ALPHABET).not.toContain(ch);
    }
  });

  it("uses the random source it is given", () => {
    expect(generateInviteCode(() => 0)).toBe("AAAAAAAA");
  });
});

describe("normaliseInviteCode", () => {
  it("accepts the formatted, spaced and lower case forms", () => {
    expect(normaliseInviteCode("kmx7-h4qp")).toBe("KMX7H4QP");
    expect(normaliseInviteCode(" KMX7 H4QP ")).toBe("KMX7H4QP");
    expect(normaliseInviteCode("KMX7H4QP")).toBe("KMX7H4QP");
  });
});

describe("formatInviteCode", () => {
  it("puts a hyphen in the middle", () => {
    expect(formatInviteCode("KMX7H4QP")).toBe("KMX7-H4QP");
  });
});

describe("hashInviteCode", () => {
  it("is the hex SHA-256 of the code", () => {
    // echo -n KMX7H4QP | sha256sum
    expect(hashInviteCode("KMX7H4QP")).toBe(
      "64e2e124b7554ad82e76a67b530a443e2de94c2e37674333cef2c46d69aacd4c",
    );
  });

  it("gives the same hash for every typed form of one code", () => {
    const a = hashInviteCode(normaliseInviteCode("kmx7-h4qp"));
    const b = hashInviteCode(normaliseInviteCode("KMX7 H4QP"));
    expect(a).toBe(b);
  });
});
```

The expected hash is a literal, worked out with `printf %s KMX7H4QP | sha256sum`, not a call to the function under test. So a wrong hash algorithm fails.

`src/lib/invites/decide.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { decideRedeem, displayState, type InviteRecord } from "./decide";

const now = new Date("2026-09-18T12:00:00Z");
const future = new Date("2026-10-18T12:00:00Z");
const past = new Date("2026-09-18T11:59:59Z");
const waiting: InviteRecord = { status: "waiting", expiresAt: future };

describe("decideRedeem", () => {
  it("grants a waiting, unexpired invite", () => {
    expect(decideRedeem(waiting, false, now)).toEqual({ kind: "grant" });
  });

  it("does not spend an invite for an account that already has a grant", () => {
    expect(decideRedeem(waiting, true, now)).toEqual({ kind: "already-granted" });
    expect(decideRedeem(null, true, now)).toEqual({ kind: "already-granted" });
  });

  it("refuses an unknown code", () => {
    expect(decideRedeem(null, false, now)).toEqual({ kind: "refuse", reason: "unknown" });
  });

  it("refuses used and cancelled invites", () => {
    expect(decideRedeem({ ...waiting, status: "used" }, false, now)).toEqual({ kind: "refuse", reason: "used" });
    expect(decideRedeem({ ...waiting, status: "cancelled" }, false, now)).toEqual({ kind: "refuse", reason: "cancelled" });
  });

  it("refuses an expired invite, including at the exact expiry moment", () => {
    expect(decideRedeem({ ...waiting, expiresAt: past }, false, now)).toEqual({ kind: "refuse", reason: "expired" });
    expect(decideRedeem({ ...waiting, expiresAt: now }, false, now)).toEqual({ kind: "refuse", reason: "expired" });
  });
});

describe("displayState", () => {
  it("reports expiry only for waiting invites", () => {
    expect(displayState(waiting, now)).toBe("waiting");
    expect(displayState({ ...waiting, expiresAt: past }, now)).toBe("expired");
    expect(displayState({ status: "used", expiresAt: past }, now)).toBe("used");
    expect(displayState({ status: "cancelled", expiresAt: past }, now)).toBe("cancelled");
  });
});
```

`src/lib/invites/allowlist.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { isEmailAllowed } from "./allowlist";

describe("isEmailAllowed", () => {
  it("allows everything when no list is set, which is production", () => {
    expect(isEmailAllowed("anyone@example.com", undefined)).toBe(true);
    expect(isEmailAllowed("anyone@example.com", "")).toBe(true);
  });

  it("allows only listed addresses, ignoring case and spaces", () => {
    const list = " tester@kelele.test , Other@Example.com ";
    expect(isEmailAllowed("TESTER@kelele.test", list)).toBe(true);
    expect(isEmailAllowed("other@example.com", list)).toBe(true);
    expect(isEmailAllowed("real.creator@gmail.com", list)).toBe(false);
  });
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `npx vitest run src/lib/invites`
Expected: FAIL, modules not found.

- [ ] **Step 3: Write the helpers**

`src/lib/invites/code.ts`. It has no `node:` import, because the code screen in the browser uses it too:

```ts
// No 0, O, 1, I or L. A creator types this from an email, often on a phone,
// and those are the characters people misread.
export const INVITE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const INVITE_CODE_LENGTH = 8;
export const INVITE_LIFETIME_DAYS = 30;

// Anything outside the alphabet is dropped, so "kmx7-h4qp", "KMX7 H4QP" and
// a pasted code with a trailing space all reach the same hash.
export function normaliseInviteCode(input: string): string {
  return input
    .toUpperCase()
    .split("")
    .filter((ch) => INVITE_ALPHABET.includes(ch))
    .join("");
}

export function formatInviteCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}
```

`src/lib/invites/hash.ts`:

```ts
import { createHash, randomInt as cryptoRandomInt } from "node:crypto";
import { INVITE_ALPHABET, INVITE_CODE_LENGTH } from "./code";

// Server only. Kept apart from code.ts so the browser bundle never pulls in
// node:crypto.
export function generateInviteCode(
  randomInt: (max: number) => number = cryptoRandomInt,
): string {
  let code = "";
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) {
    code += INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)];
  }
  return code;
}

// Only this hash is stored. Reading the database does not reveal a code that
// still works.
export function hashInviteCode(normalised: string): string {
  return createHash("sha256").update(normalised).digest("hex");
}
```

`src/lib/invites/decide.ts`:

```ts
export type InviteStatus = "waiting" | "used" | "cancelled";

export interface InviteRecord {
  status: InviteStatus;
  expiresAt: Date;
}

export type RefusalReason = "unknown" | "used" | "cancelled" | "expired";

export type RedeemDecision =
  | { kind: "grant" }
  | { kind: "already-granted" }
  | { kind: "refuse"; reason: RefusalReason };

// An account that already has a grant never spends another invite. That
// covers someone who used a code, left, and pasted it again later.
export function decideRedeem(
  invite: InviteRecord | null,
  hasGrant: boolean,
  now: Date,
): RedeemDecision {
  if (hasGrant) return { kind: "already-granted" };
  if (!invite) return { kind: "refuse", reason: "unknown" };
  if (invite.status === "used") return { kind: "refuse", reason: "used" };
  if (invite.status === "cancelled") return { kind: "refuse", reason: "cancelled" };
  if (invite.expiresAt.getTime() <= now.getTime()) {
    return { kind: "refuse", reason: "expired" };
  }
  return { kind: "grant" };
}

export type InviteDisplayState = "waiting" | "used" | "cancelled" | "expired";

// Expired is worked out, never stored, so it cannot drift from expiresAt.
export function displayState(invite: InviteRecord, now: Date): InviteDisplayState {
  if (invite.status !== "waiting") return invite.status;
  return invite.expiresAt.getTime() <= now.getTime() ? "expired" : "waiting";
}

export const REFUSAL_MESSAGES: Record<RefusalReason | "rate-limited", string> = {
  unknown: "That code is not one we sent. Check it against your email and try again.",
  used: "That code has already been used. Ask the person who invited you for a new one.",
  cancelled: "That code was cancelled. Ask the person who invited you for a new one.",
  expired: "That code has expired. Ask the person who invited you for a new one.",
  "rate-limited": "Too many tries. Wait a minute, then try again.",
};
```

`src/lib/invites/allowlist.ts`:

```ts
// Staging sets INVITE_EMAIL_ALLOWLIST so testing can never email a real
// creator. Production leaves it unset, which allows every address.
export function isEmailAllowed(email: string, allowlistRaw: string | undefined): boolean {
  const list = (allowlistRaw ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length > 0);
  if (list.length === 0) return true;
  return list.includes(email.trim().toLowerCase());
}
```

- [ ] **Step 4: Run the tests and see them pass**

Run: `npx vitest run src/lib/invites`
Expected: PASS, all three files.

- [ ] **Step 5: Commit**

```bash
git add src/lib/invites
git commit -m "Add invite code, decision and allow list helpers"
```

---

### Task 2: Firestore rules and a rules check against staging

**Files:**
- Modify: `firestore.rules`
- Create: `scripts/check-invite-rules.mjs`
- Modify: `AGENTS.md` (Creator data section)

**Interfaces:**
- Produces: collection names `invites` and `applyGrants`, used by Tasks 3 to 6. Rules: `invites` admin read, no client write. `applyGrants/{uid}` owner and admin read, no client write. Non-admin `creators` create requires `applyGrants/{uid}`.

- [ ] **Step 1: Write the rules check script (the failing test)**

`scripts/check-invite-rules.mjs` signs in as real staging test accounts with the Firebase client SDK and tries each write. It uses the Admin SDK only to set up and clean up. It refuses to run against any project except `kelele-genius-staging`.

```js
// Checks the invite rules against the staging Firestore project. There is no
// emulator in this repo, so the rules are tested where they run.
//
// Needs FIREBASE_SERVICE_ACCOUNT_PATH pointing at the STAGING service account,
// and the staging NEXT_PUBLIC_FIREBASE_* values in the environment (source
// .env.local). Creates two throwaway accounts and deletes them, with every
// document they made, in a finally block.
import { readFileSync } from "node:fs";
import { initializeApp as initAdmin, cert } from "firebase-admin/app";
import { getAuth as getAdminAuth } from "firebase-admin/auth";
import { getFirestore as getAdminDb, FieldValue } from "firebase-admin/firestore";
import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { getFirestore, doc, setDoc, getDoc, collection, getDocs, deleteDoc } from "firebase/firestore";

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

const PASSWORD = `rules-check-${Date.now()}-x`;
const made = { uids: [], creatorIds: [], invites: [] };
let failures = 0;

function check(name, ok) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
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

async function makeAccount(label) {
  const email = `rules-check-${label}-${Date.now()}@kelele.test`;
  const user = await adminAuth.createUser({ email, password: PASSWORD });
  made.uids.push(user.uid);
  await adminDb.collection("users").doc(user.uid).set({
    name: label, email, role: "finder", initials: "RC", bookmarks: [],
  });
  return { uid: user.uid, email };
}

function pendingCreator(uid) {
  return { userId: uid, name: "Rules Check", status: "pending", isPublic: false };
}

try {
  const plain = await makeAccount("plain");
  const granted = await makeAccount("granted");
  await adminDb.collection("applyGrants").doc(granted.uid).set({
    inviteId: "rules-check", grantedAt: FieldValue.serverTimestamp(),
  });
  const inviteId = `rules-check-${Date.now()}`;
  made.invites.push(inviteId);
  await adminDb.collection("invites").doc(inviteId).set({ status: "waiting", email: "x@kelele.test" });

  // Account without a grant.
  await signInWithEmailAndPassword(auth, plain.email, PASSWORD);
  const plainCreator = doc(collection(db, "creators"));
  made.creatorIds.push(plainCreator.id);
  check("no grant: creator create is denied",
    (await attempt(() => setDoc(plainCreator, pendingCreator(plain.uid)))) === "denied");
  check("no grant: cannot write its own applyGrants",
    (await attempt(() => setDoc(doc(db, "applyGrants", plain.uid), { inviteId: "forged" }))) === "denied");
  check("non-admin: cannot read invites",
    (await attempt(() => getDocs(collection(db, "invites")))) === "denied");
  check("non-admin: cannot write invites",
    (await attempt(() => setDoc(doc(db, "invites", "forged"), { status: "waiting" }))) === "denied");
  check("non-admin: cannot read another account's grant",
    (await attempt(() => getDoc(doc(db, "applyGrants", granted.uid)))) === "denied");
  await signOut(auth);

  // Account with a grant.
  await signInWithEmailAndPassword(auth, granted.email, PASSWORD);
  check("grant: can read its own grant",
    (await attempt(() => getDoc(doc(db, "applyGrants", granted.uid)))) === "allowed");
  const grantedCreator = doc(collection(db, "creators"));
  made.creatorIds.push(grantedCreator.id);
  check("grant: creator create is allowed",
    (await attempt(() => setDoc(grantedCreator, pendingCreator(granted.uid)))) === "allowed");
  check("grant: cannot delete its own grant",
    (await attempt(() => deleteDoc(doc(db, "applyGrants", granted.uid)))) === "denied");
  check("grant: owner can still update its own creator record",
    (await attempt(() => setDoc(grantedCreator, { name: "Rules Check Edited" }, { merge: true }))) === "allowed");
  await signOut(auth);
} finally {
  for (const id of made.creatorIds) await adminDb.collection("creators").doc(id).delete().catch(() => {});
  for (const id of made.invites) await adminDb.collection("invites").doc(id).delete().catch(() => {});
  for (const uid of made.uids) {
    await adminDb.collection("applyGrants").doc(uid).delete().catch(() => {});
    await adminDb.collection("users").doc(uid).delete().catch(() => {});
    await adminAuth.deleteUser(uid).catch((e) => console.error(`cleanup: could not delete ${uid}`, e));
  }
  console.log(`Cleaned up ${made.uids.length} accounts, ${made.creatorIds.length} creator docs, ${made.invites.length} invites.`);
}

console.log(failures === 0 ? "All rule checks passed." : `${failures} rule check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
```

- [ ] **Step 2: Run it against the current staging rules and see it fail**

Run (staging service account path and `.env.local` values, never production):
`set -a; . ./.env.local; set +a; FIREBASE_SERVICE_ACCOUNT_PATH=<staging sa path> node scripts/check-invite-rules.mjs`
Expected: FAIL on "no grant: creator create is denied" (today anyone may create). Cleanup line prints.

- [ ] **Step 3: Change the rules**

In `firestore.rules`, inside the non-admin branch of `allow create` on `creators/{id}`, add after `request.resource.data.isPublic == false`:

```
            // Creators join by invite. The grant is written only by the
            // server, when an invite code is used (src/lib/invites/server.ts),
            // so an account without one cannot apply even by writing here
            // directly. Updates are not gated: people who applied before
            // invites existed can still edit their application.
            && exists(/databases/$(database)/documents/applyGrants/$(request.auth.uid))
```

Add two blocks after `creators/{id}` and before `waitlist/{email}`:

```
    // ── invites/{codeHash} ─────────────────────────────────────
    // One document per invite, keyed by the SHA-256 of its code, so the
    // database never holds a code that works. Only the server writes these,
    // through the Admin SDK. Admins read them for the Invites tab.
    match /invites/{id} {
      allow read: if isAdmin();
      allow write: if false;
    }

    // ── applyGrants/{uid} ──────────────────────────────────────
    // An account may apply as a creator once this exists. Written only by
    // the server when an invite is used. The owner reads it to know whether
    // to skip the code screen.
    match /applyGrants/{uid} {
      allow read: if isAdmin() || (isSignedIn() && request.auth.uid == uid);
      allow write: if false;
    }
```

- [ ] **Step 4: Deploy the rules to staging only and re-run the check**

Run: `npx firebase-tools deploy --only firestore:rules --project kelele-genius-staging`
Run the Step 2 command again.
Expected: every line PASS, then the cleanup line, then "All rule checks passed."

Staging applications without a grant now fail until Task 8 ships. That is expected on staging only.

- [ ] **Step 5: Record the rule in AGENTS.md**

Append to the "Creator data" section of `AGENTS.md`:

```markdown
Creators join by invite. A non-admin creator create requires
`applyGrants/{uid}`, which only the server writes, inside the transaction in
`src/lib/invites/server.ts` that marks the invite used. `invites` and
`applyGrants` have no client write at all. Invite documents are keyed by the
SHA-256 of the code, and the code itself is never stored or logged. On
production, deploy the app before these rules: rules first would refuse
uninvited applications with a raw Firestore error, because the code screen
would not exist yet. `scripts/check-invite-rules.mjs` checks the rules against
staging and refuses any other project.
```

- [ ] **Step 6: Commit**

```bash
git add firestore.rules scripts/check-invite-rules.mjs AGENTS.md
git commit -m "Require an invite grant before a creator application"
```

---

### Task 3: Server: use a code and read the grant

**Files:**
- Create: `src/lib/auth/verify-request.ts`, `src/lib/invites/server.ts`
- Create: `src/app/api/invites/redeem/route.ts`, `src/app/api/invites/grant/route.ts`

**Interfaces:**
- Consumes: `normaliseInviteCode`, `hashInviteCode`, `decideRedeem`, `INVITE_CODE_LENGTH` (Task 1).
- Produces:
  - `verifyBearer(req: Request): Promise<{ uid: string } | { error: NextResponse }>`
  - `requireAdmin(req: Request): Promise<{ uid: string } | { error: NextResponse }>`
  - `redeemInvite(uid: string, rawCode: string): Promise<RedeemDecision>`
  - `hasApplyGrant(uid: string): Promise<boolean>`
  - `POST /api/invites/redeem` body `{ code: string }`: 200 `{ granted: true }`, or 400 `{ reason }`, or 401, or 500 `{ error }`.
  - `GET /api/invites/grant`: 200 `{ granted: boolean }`, or 401, or 500.

- [ ] **Step 1: Write the request helpers**

`src/lib/auth/verify-request.ts`:

```ts
import "server-only";
import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";

// The uid always comes from a verified ID token, never from the body, so
// nobody can act as another account by naming its uid.
export async function verifyBearer(
  req: Request,
): Promise<{ uid: string } | { error: NextResponse }> {
  const match = (req.headers.get("authorization") ?? "").match(/^Bearer (.+)$/);
  if (!match) {
    return { error: NextResponse.json({ error: "Please sign in first." }, { status: 401 }) };
  }
  try {
    const decoded = await adminAuth.verifyIdToken(match[1]);
    return { uid: decoded.uid };
  } catch (err) {
    console.error("[auth] ID token rejected", err instanceof Error ? err.message : err);
    return { error: NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401 }) };
  }
}

// Same check the Firestore rules make: role "admin" on users/{uid}.
export async function requireAdmin(
  req: Request,
): Promise<{ uid: string } | { error: NextResponse }> {
  const who = await verifyBearer(req);
  if ("error" in who) return who;
  const snap = await adminDb.collection("users").doc(who.uid).get();
  if (snap.data()?.role !== "admin") {
    return { error: NextResponse.json({ error: "Only admins can manage invites." }, { status: 403 }) };
  }
  return who;
}
```

- [ ] **Step 2: Write the server module (redeem and grant part)**

`src/lib/invites/server.ts`:

```ts
import "server-only";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { normaliseInviteCode, INVITE_CODE_LENGTH } from "./code";
import { hashInviteCode } from "./hash";
import { decideRedeem, type InviteRecord, type RedeemDecision } from "./decide";

export const invitesCol = () => adminDb.collection("invites");
export const grantsCol = () => adminDb.collection("applyGrants");

export function toInviteRecord(data: FirebaseFirestore.DocumentData | undefined): InviteRecord | null {
  if (!data) return null;
  const status = data.status;
  const expiresAt = data.expiresAt instanceof Timestamp ? data.expiresAt.toDate() : null;
  if ((status !== "waiting" && status !== "used" && status !== "cancelled") || !expiresAt) {
    // A malformed invite is treated as unknown rather than as valid.
    return null;
  }
  return { status, expiresAt };
}

// The invite read, the grant read and both writes run in one transaction.
// If two people submit the same code at the same moment, Firestore runs
// them one after the other, so the second reads status "used" and is refused.
export async function redeemInvite(uid: string, rawCode: string): Promise<RedeemDecision> {
  const code = normaliseInviteCode(rawCode);
  if (code.length !== INVITE_CODE_LENGTH) {
    // Skip the database for input that cannot be a code, but still check
    // the grant, so a granted account is never told its code is wrong.
    const has = await hasApplyGrant(uid);
    return has ? { kind: "already-granted" } : { kind: "refuse", reason: "unknown" };
  }
  const inviteRef = invitesCol().doc(hashInviteCode(code));
  const grantRef = grantsCol().doc(uid);

  const decision = await adminDb.runTransaction(async (tx) => {
    const [inviteSnap, grantSnap] = await Promise.all([tx.get(inviteRef), tx.get(grantRef)]);
    const decided = decideRedeem(toInviteRecord(inviteSnap.data()), grantSnap.exists, new Date());
    if (decided.kind === "grant") {
      tx.update(inviteRef, { status: "used", usedBy: uid, usedAt: FieldValue.serverTimestamp() });
      tx.set(grantRef, { inviteId: inviteRef.id, grantedAt: FieldValue.serverTimestamp() });
    }
    return decided;
  });

  // The invite id is logged, never the code.
  console.log(
    `[invites] redeem uid=${uid} invite=${inviteRef.id.slice(0, 12)} outcome=${
      decision.kind === "refuse" ? `refuse:${decision.reason}` : decision.kind
    }`,
  );
  return decision;
}

export async function hasApplyGrant(uid: string): Promise<boolean> {
  return (await grantsCol().doc(uid).get()).exists;
}
```

- [ ] **Step 3: Write the two routes**

`src/app/api/invites/redeem/route.ts`:

```ts
import { NextResponse } from "next/server";
import { verifyBearer } from "@/lib/auth/verify-request";
import { redeemInvite } from "@/lib/invites/server";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const who = await verifyBearer(req);
  if ("error" in who) return who.error;

  let code: unknown;
  try {
    ({ code } = await req.json());
  } catch {
    return NextResponse.json({ reason: "unknown" }, { status: 400 });
  }
  if (typeof code !== "string") {
    return NextResponse.json({ reason: "unknown" }, { status: 400 });
  }

  try {
    const decision = await redeemInvite(who.uid, code);
    if (decision.kind === "refuse") {
      return NextResponse.json({ reason: decision.reason }, { status: 400 });
    }
    return NextResponse.json({ granted: true });
  } catch (err) {
    console.error(`[invites] redeem failed uid=${who.uid}`, err);
    return NextResponse.json(
      { error: "We could not check your code just now. Please try again." },
      { status: 500 },
    );
  }
}
```

`src/app/api/invites/grant/route.ts`:

```ts
import { NextResponse } from "next/server";
import { verifyBearer } from "@/lib/auth/verify-request";
import { hasApplyGrant } from "@/lib/invites/server";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const who = await verifyBearer(req);
  if ("error" in who) return who.error;
  try {
    return NextResponse.json({ granted: await hasApplyGrant(who.uid) });
  } catch (err) {
    console.error(`[invites] grant check failed uid=${who.uid}`, err);
    return NextResponse.json({ error: "Could not check your invite." }, { status: 500 });
  }
}
```

- [ ] **Step 4: Build and test**

Run: `npm run build && npm test`
Expected: both pass. These routes are exercised end to end in Task 9.

- [ ] **Step 5: Commit**

```bash
git add src/lib/auth/verify-request.ts src/lib/invites/server.ts src/app/api/invites/redeem src/app/api/invites/grant
git commit -m "Add the routes that use an invite code and report the grant"
```

---

### Task 4: The invite email

**Files:**
- Create: `src/lib/invites/email-content.ts`, `src/lib/invites/email-content.test.ts`, `src/lib/invites/send-email.ts`
- Modify: `package.json`, `package-lock.json`

**Interfaces:**
- Consumes: `formatInviteCode` (Task 1).
- Produces:
  - `inviteEmailContent(args: { code: string; siteUrl: string; expiresAt: Date }): { subject: string; plainText: string; html: string }`
  - `class EmailNotConfiguredError extends Error`
  - `sendInviteEmail(to: string, content: { subject; plainText; html }): Promise<void>`: throws on any failure.
  - Env: `AZURE_EMAIL_CONNECTION_STRING`, `INVITE_SENDER_ADDRESS`, `SITE_URL`, `INVITE_EMAIL_ALLOWLIST`.

- [ ] **Step 1: Write the failing content test**

`src/lib/invites/email-content.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { inviteEmailContent } from "./email-content";

const args = {
  code: "KMX7H4QP",
  siteUrl: "https://genius-staging.fikia.app",
  expiresAt: new Date("2026-10-18T09:00:00Z"),
};

describe("inviteEmailContent", () => {
  const c = inviteEmailContent(args);

  it("shows the code the way the creator types it", () => {
    expect(c.plainText).toContain("KMX7-H4QP");
    expect(c.html).toContain("KMX7-H4QP");
  });

  it("links to the apply page with the code, on the given site", () => {
    const link = "https://genius-staging.fikia.app/apply?code=KMX7-H4QP";
    expect(c.plainText).toContain(link);
    expect(c.html).toContain(`href="${link}"`);
  });

  it("states the expiry date in Kampala time", () => {
    expect(c.plainText).toContain("18 October 2026");
  });

  it("uses no em or en dashes", () => {
    for (const s of [c.subject, c.plainText, c.html]) {
      expect(s).not.toMatch(/[\u2013\u2014]/);
    }
  });

  it("drops a trailing slash on the site address", () => {
    const d = inviteEmailContent({ ...args, siteUrl: "https://genius-staging.fikia.app/" });
    expect(d.plainText).toContain("https://genius-staging.fikia.app/apply?code=");
  });
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `npx vitest run src/lib/invites/email-content.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Write the content**

`src/lib/invites/email-content.ts`:

```ts
import { formatInviteCode } from "./code";

export function inviteEmailContent({
  code,
  siteUrl,
  expiresAt,
}: {
  code: string;
  siteUrl: string;
  expiresAt: Date;
}) {
  const shown = formatInviteCode(code);
  const link = `${siteUrl.replace(/\/+$/, "")}/apply?code=${shown}`;
  // The audience is in Uganda, so the date is Kampala time, not UTC.
  const expires = expiresAt.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Kampala",
  });

  const subject = "Your invitation to join Kelele as a creator";

  const plainText = [
    "Hello,",
    "",
    "You are invited to join Kelele Collective as a creator.",
    "",
    `Your invite code is: ${shown}`,
    "",
    `Start your application here: ${link}`,
    "",
    `The code works once and expires on ${expires}.`,
    "",
    "Kelele Collective",
  ].join("\n");

  const html = `<!doctype html>
<html><body style="font-family:Arial,sans-serif;color:#1a1a1a;line-height:1.5">
<p>Hello,</p>
<p>You are invited to join Kelele Collective as a creator.</p>
<p>Your invite code is:</p>
<p style="font-size:24px;font-weight:bold;letter-spacing:2px">${shown}</p>
<p><a href="${link}" style="display:inline-block;padding:12px 20px;background:#E8547C;color:#fff;text-decoration:none;border-radius:8px">Start your application</a></p>
<p style="font-size:13px;color:#555">The code works once and expires on ${expires}. If the button does not work, open this address: ${link}</p>
<p>Kelele Collective</p>
</body></html>`;

  return { subject, plainText, html };
}
```

- [ ] **Step 4: Run the test and see it pass**

Run: `npx vitest run src/lib/invites/email-content.test.ts`
Expected: PASS.

- [ ] **Step 5: Install the Azure client and write the sender**

Run: `npm install @azure/communication-email`

`src/lib/invites/send-email.ts`:

```ts
import "server-only";
import { EmailClient } from "@azure/communication-email";

export class EmailNotConfiguredError extends Error {
  constructor() {
    super("Invite email is not set up yet. AZURE_EMAIL_CONNECTION_STRING or INVITE_SENDER_ADDRESS is missing.");
  }
}

// Throws on every failure. The caller writes the invite only after this
// returns, so a failed send never leaves an invite nobody received.
export async function sendInviteEmail(
  to: string,
  content: { subject: string; plainText: string; html: string },
): Promise<void> {
  const connectionString = process.env.AZURE_EMAIL_CONNECTION_STRING;
  const senderAddress = process.env.INVITE_SENDER_ADDRESS;
  if (!connectionString || !senderAddress) throw new EmailNotConfiguredError();

  const client = new EmailClient(connectionString);
  const poller = await client.beginSend({
    senderAddress,
    content,
    recipients: { to: [{ address: to }] },
  });
  const result = await poller.pollUntilDone();
  if (result.status !== "Succeeded") {
    throw new Error(`Azure email status ${result.status}: ${result.error?.message ?? "no detail"}`);
  }
  console.log(`[invites] email sent id=${result.id}`);
}
```

- [ ] **Step 6: Build and commit**

Run: `npm run build && npm test`
Expected: both pass.

```bash
git add package.json package-lock.json src/lib/invites/email-content.ts src/lib/invites/email-content.test.ts src/lib/invites/send-email.ts
git commit -m "Add the invite email and the Azure sender"
```

---

### Task 5: Admin routes: send, cancel, resend

**Files:**
- Modify: `src/lib/invites/server.ts` (add the send part)
- Create: `src/lib/invites/error-response.ts`, `src/app/api/invites/route.ts`, `src/app/api/invites/[id]/cancel/route.ts`, `src/app/api/invites/[id]/resend/route.ts`

**Interfaces:**
- Consumes: `requireAdmin` (Task 3), `generateInviteCode`, `hashInviteCode`, `formatInviteCode`, `INVITE_LIFETIME_DAYS` (Task 1), `isEmailAllowed` (Task 1), `inviteEmailContent`, `sendInviteEmail`, `EmailNotConfiguredError` (Task 4).
- Produces:
  - `createAndSendInvite(email: string, adminUid: string): Promise<{ id: string; code: string }>`, where `code` is formatted `XXXX-XXXX`.
  - `cancelInvite(id: string): Promise<"cancelled" | "not-waiting" | "missing">`
  - `class InviteRefusedError extends Error` (message is shown to the admin).
  - `POST /api/invites` `{ email }` returns 200 `{ id, code }`, or 400/403/500/503 `{ error }`.
  - `POST /api/invites/{id}/cancel` returns 200 `{ ok: true }`, or 404/409 `{ error }`.
  - `POST /api/invites/{id}/resend` returns 200 `{ id, code, old }`, where `old` is `"cancelled" | "not-waiting" | "missing" | "failed"`, or 400/404/500/503 `{ error }`.
  - `inviteErrorResponse(err: unknown, action: string): NextResponse` from `error-response.ts`.

- [ ] **Step 1: Add the send and cancel functions to `src/lib/invites/server.ts`**

Add these imports at the top of the file:

```ts
import { generateInviteCode } from "./hash";
import { isEmailAllowed } from "./allowlist";
import { inviteEmailContent } from "./email-content";
import { sendInviteEmail } from "./send-email";
```

Merge `generateInviteCode` into the existing import from `./hash`, and add `formatInviteCode` and `INVITE_LIFETIME_DAYS` to the existing import from `./code`, rather than importing either module twice. Then append:

```ts
export class InviteRefusedError extends Error {}

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function createAndSendInvite(
  rawEmail: string,
  adminUid: string,
): Promise<{ id: string; code: string }> {
  const email = rawEmail.trim().toLowerCase();
  if (!EMAIL_SHAPE.test(email)) {
    throw new InviteRefusedError("That does not look like an email address.");
  }
  if (!isEmailAllowed(email, process.env.INVITE_EMAIL_ALLOWLIST)) {
    throw new InviteRefusedError(
      "This site only sends invites to test addresses. Add the address to INVITE_EMAIL_ALLOWLIST first.",
    );
  }
  const siteUrl = process.env.SITE_URL;
  if (!siteUrl) {
    throw new Error("SITE_URL is not set, so the invite link cannot be built.");
  }

  const code = generateInviteCode();
  const id = hashInviteCode(code);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + INVITE_LIFETIME_DAYS * 24 * 60 * 60 * 1000);

  // Send first, write second. A failed send throws before anything is saved.
  await sendInviteEmail(email, inviteEmailContent({ code, siteUrl, expiresAt }));

  // create() fails if the id exists. A collision needs two equal random codes
  // out of about 850 billion, and failing loudly is still right if it happens.
  await invitesCol().doc(id).create({
    email,
    createdBy: adminUid,
    createdAt: Timestamp.fromDate(now),
    expiresAt: Timestamp.fromDate(expiresAt),
    status: "waiting",
    usedBy: null,
    usedAt: null,
  });
  console.log(`[invites] sent invite=${id.slice(0, 12)} by=${adminUid}`);
  return { id, code: formatInviteCode(code) };
}

// Conditional on the stored status, inside a transaction, so a cancel can
// never overwrite a redeem that landed a moment earlier.
export async function cancelInvite(id: string): Promise<"cancelled" | "not-waiting" | "missing"> {
  const ref = invitesCol().doc(id);
  return adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return "missing";
    if (snap.data()?.status !== "waiting") return "not-waiting";
    tx.update(ref, { status: "cancelled", cancelledAt: FieldValue.serverTimestamp() });
    return "cancelled";
  });
}

export async function inviteEmailFor(id: string): Promise<string | null> {
  const snap = await invitesCol().doc(id).get();
  const email = snap.data()?.email;
  return typeof email === "string" ? email : null;
}
```

- [ ] **Step 2: Write the routes**

`src/lib/invites/error-response.ts`. It lives outside the route files because a Next route file may only export its handlers and route config:

```ts
import "server-only";
import { NextResponse } from "next/server";
import { InviteRefusedError } from "./server";
import { EmailNotConfiguredError } from "./send-email";

export function inviteErrorResponse(err: unknown, action: string) {
  if (err instanceof InviteRefusedError) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
  if (err instanceof EmailNotConfiguredError) {
    console.error(`[invites] ${action} refused: email not configured`);
    return NextResponse.json({ error: err.message }, { status: 503 });
  }
  console.error(`[invites] ${action} failed`, err);
  return NextResponse.json(
    { error: "The invite could not be sent, so nothing was saved. Please try again." },
    { status: 500 },
  );
}
```

`src/app/api/invites/route.ts`:

```ts
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/verify-request";
import { createAndSendInvite } from "@/lib/invites/server";
import { inviteErrorResponse } from "@/lib/invites/error-response";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const admin = await requireAdmin(req);
  if ("error" in admin) return admin.error;

  let email: unknown;
  try {
    ({ email } = await req.json());
  } catch {
    return NextResponse.json({ error: "Enter an email address." }, { status: 400 });
  }
  if (typeof email !== "string" || !email.trim()) {
    return NextResponse.json({ error: "Enter an email address." }, { status: 400 });
  }

  try {
    return NextResponse.json(await createAndSendInvite(email, admin.uid));
  } catch (err) {
    return inviteErrorResponse(err, "send");
  }
}
```

`src/app/api/invites/[id]/cancel/route.ts`:

```ts
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/verify-request";
import { cancelInvite } from "@/lib/invites/server";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(req);
  if ("error" in admin) return admin.error;
  const { id } = await params;
  try {
    const result = await cancelInvite(id);
    if (result === "missing") return NextResponse.json({ error: "That invite no longer exists." }, { status: 404 });
    if (result === "not-waiting") return NextResponse.json({ error: "Only a waiting invite can be cancelled." }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(`[invites] cancel failed invite=${id.slice(0, 12)}`, err);
    return NextResponse.json({ error: "Could not cancel the invite. Please try again." }, { status: 500 });
  }
}
```

`src/app/api/invites/[id]/resend/route.ts`:

```ts
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/verify-request";
import { cancelInvite, createAndSendInvite, inviteEmailFor } from "@/lib/invites/server";
import { inviteErrorResponse } from "@/lib/invites/error-response";

export const runtime = "nodejs";

// Send the new invite first, then cancel the old one. If the send fails, the
// old invite still works, so the creator is never left with no valid code.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(req);
  if ("error" in admin) return admin.error;
  const { id } = await params;

  const email = await inviteEmailFor(id).catch((err) => {
    console.error(`[invites] resend lookup failed invite=${id.slice(0, 12)}`, err);
    return null;
  });
  if (!email) return NextResponse.json({ error: "That invite no longer exists." }, { status: 404 });

  let created: { id: string; code: string };
  try {
    created = await createAndSendInvite(email, admin.uid);
  } catch (err) {
    return inviteErrorResponse(err, "resend");
  }

  // "not-waiting" is normal for an expired or used invite: its code is
  // already dead. Only "failed" means an old code may still work.
  const old = await cancelInvite(id).catch((err) => {
    console.error(`[invites] resend could not cancel old invite=${id.slice(0, 12)}`, err);
    return "failed" as const;
  });
  return NextResponse.json({ ...created, old });
}
```

- [ ] **Step 3: Build and commit**

Run: `npm run build && npm test`
Expected: both pass.

```bash
git add src/lib/invites/server.ts src/app/api/invites
git commit -m "Add admin routes to send, cancel and resend invites"
```

---

### Task 6: Admin Invites tab

**Files:**
- Create: `src/components/admin/invites-panel.tsx`
- Modify: `src/app/(app)/admin/page.tsx`

**Interfaces:**
- Consumes: `POST /api/invites`, `POST /api/invites/{id}/cancel`, `POST /api/invites/{id}/resend` (Task 5). `displayState` (Task 1). Firestore `invites` (admin read, Task 2).
- Produces: `InvitesPanel()`, a client component with no props.

- [ ] **Step 1: Write the panel**

`src/components/admin/invites-panel.tsx`. It reuses the admin page's existing look: white `rounded-xl` bordered list, `bg-kelele-pink` primary button, `text-kelele-gray-mid` secondary text, and `toast` from `sonner` as the wizard does.

```tsx
"use client";

import { useEffect, useState } from "react";
import { collection, onSnapshot, orderBy, query, Timestamp } from "firebase/firestore";
import { toast } from "sonner";
import { Copy, Loader2 } from "lucide-react";
import { auth, db } from "@/lib/firebase/client";
import { displayState, type InviteDisplayState, type InviteStatus } from "@/lib/invites/decide";
import { FieldLabel } from "@/components/ui/field-label";

interface InviteRow {
  id: string;
  email: string;
  status: InviteStatus;
  createdAt: Date | null;
  expiresAt: Date;
  usedBy: string | null;
  usedAt: Date | null;
}

const STATE_LABEL: Record<InviteDisplayState, string> = {
  waiting: "Waiting",
  used: "Used",
  expired: "Expired",
  cancelled: "Cancelled",
};

const STATE_CLASS: Record<InviteDisplayState, string> = {
  waiting: "bg-kelele-orange-glow text-kelele-orange",
  used: "bg-kelele-green-glow text-kelele-green",
  expired: "bg-kelele-gray-light text-kelele-gray-mid",
  cancelled: "bg-kelele-gray-light text-kelele-gray-mid",
};

function toDate(v: unknown): Date | null {
  return v instanceof Timestamp ? v.toDate() : null;
}

function kampala(d: Date | null): string {
  return d
    ? d.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Kampala" })
    : "";
}

async function callInviteApi(path: string, body?: unknown) {
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) throw new Error("Your session has expired. Sign in again.");
  const res = await fetch(path, {
    method: "POST",
    headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`[invites] ${path} failed ${res.status}`, data);
    throw new Error(typeof data.error === "string" ? data.error : `Request failed (${res.status}).`);
  }
  return data;
}

export function InvitesPanel() {
  const [rows, setRows] = useState<InviteRow[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [justSent, setJustSent] = useState<{ email: string; code: string } | null>(null);

  useEffect(() => {
    const q = query(collection(db, "invites"), orderBy("createdAt", "desc"));
    return onSnapshot(
      q,
      (snap) => {
        setRows(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              email: typeof x.email === "string" ? x.email : "",
              status: x.status as InviteStatus,
              createdAt: toDate(x.createdAt),
              expiresAt: toDate(x.expiresAt) ?? new Date(0),
              usedBy: typeof x.usedBy === "string" ? x.usedBy : null,
              usedAt: toDate(x.usedAt),
            };
          }),
        );
        setLoading(false);
        setLoadError(null);
      },
      (err) => {
        console.error("[invites] list failed", err);
        setLoadError("Could not load invites. Refresh the page to try again.");
        setLoading(false);
      },
    );
  }, []);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      toast.error("Enter an email address.");
      return;
    }
    setSending(true);
    try {
      const data = await callInviteApi("/api/invites", { email: trimmed });
      setJustSent({ email: trimmed, code: data.code });
      setEmail("");
      toast.success(`Invite sent to ${trimmed}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The invite could not be sent.");
    } finally {
      setSending(false);
    }
  }

  async function cancel(id: string) {
    setBusyId(id);
    try {
      await callInviteApi(`/api/invites/${id}/cancel`);
      toast.success("Invite cancelled.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not cancel the invite.");
    } finally {
      setBusyId(null);
    }
  }

  async function resend(row: InviteRow) {
    setBusyId(row.id);
    try {
      const data = await callInviteApi(`/api/invites/${row.id}/resend`);
      setJustSent({ email: row.email, code: data.code });
      if (data.old === "failed") {
        toast.error(`New invite sent to ${row.email}, but the old code could not be cancelled. Cancel it by hand.`);
      } else {
        toast.success(`New invite sent to ${row.email}. The old code no longer works.`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not resend the invite.");
    } finally {
      setBusyId(null);
    }
  }

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Code copied.");
    } catch (err) {
      console.error("[invites] copy failed", err);
      toast.error("Could not copy. Select the code and copy it by hand.");
    }
  }

  const now = new Date();

  return (
    <div>
      <form onSubmit={send} className="max-w-[480px] bg-white rounded-xl border border-kelele-gray-border p-5">
        <FieldLabel htmlFor="invite-email">Creator email</FieldLabel>
        <div className="mt-1.5 flex gap-2">
          <input
            id="invite-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            className="flex-1 rounded-[10px] border border-kelele-gray-border px-3 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={sending}
            className="px-4 rounded-[10px] bg-kelele-pink text-white font-semibold text-sm hover:bg-kelele-pink-dark disabled:opacity-60 flex items-center gap-2"
          >
            {sending && <Loader2 size={16} className="animate-spin" />}
            Send invite
          </button>
        </div>
        {justSent && (
          <div className="mt-4 p-3 rounded-lg bg-kelele-pink-glow text-sm text-kelele-pink-dark">
            <p>
              Code for {justSent.email}. It is shown only now. Copy it if you want to send it another way too.
            </p>
            <div className="mt-2 flex items-center gap-3">
              <span className="font-mono font-bold text-lg tracking-widest">{justSent.code}</span>
              <button
                type="button"
                onClick={() => copyCode(justSent.code)}
                className="flex items-center gap-1 font-semibold hover:underline"
              >
                <Copy size={14} /> Copy code
              </button>
            </div>
          </div>
        )}
      </form>

      <div className="mt-6 bg-white rounded-xl border border-kelele-gray-border overflow-hidden">
        {loading ? (
          <div className="py-16 flex justify-center">
            <div className="h-8 w-8 border-2 border-kelele-pink border-t-transparent rounded-full animate-spin" />
          </div>
        ) : loadError ? (
          <div className="py-12 text-center text-sm text-kelele-red">{loadError}</div>
        ) : rows.length === 0 ? (
          <div className="py-12 text-center text-sm text-kelele-gray-mid">No invites sent yet.</div>
        ) : (
          rows.map((row, i) => {
            const state = displayState(row, now);
            return (
              <div
                key={row.id}
                className={
                  "flex flex-wrap items-center gap-3 px-5 py-4 " +
                  (i > 0 ? "border-t border-kelele-gray-border" : "")
                }
              >
                <div className="flex-1 min-w-[200px]">
                  <div className="text-sm font-semibold text-kelele-dark">{row.email}</div>
                  <div className="text-xs text-kelele-gray-mid">
                    Sent {kampala(row.createdAt)}
                    {state === "waiting" && `. Expires ${kampala(row.expiresAt)}`}
                    {state === "used" && `. Used ${kampala(row.usedAt)} by account ${row.usedBy}`}
                  </div>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${STATE_CLASS[state]}`}>
                  {STATE_LABEL[state]}
                </span>
                {(state === "waiting" || state === "expired") && (
                  <button
                    type="button"
                    disabled={busyId === row.id}
                    onClick={() => resend(row)}
                    className="text-sm font-semibold text-kelele-pink hover:underline disabled:opacity-60"
                  >
                    Resend
                  </button>
                )}
                {state === "waiting" && (
                  <button
                    type="button"
                    disabled={busyId === row.id}
                    onClick={() => cancel(row.id)}
                    className="text-sm font-semibold text-kelele-gray-mid hover:underline disabled:opacity-60"
                  >
                    Cancel
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
```

Check before writing: `FieldLabel`'s real props (`src/components/ui/field-label.tsx`), that `sonner` is what the wizard's `toast` comes from, and that the colour tokens used above exist in `globals.css`. Use what is there. Do not invent tokens.

An expired invite can be resent. Its old code is already dead, so the resend route reports `old: "not-waiting"`, and the panel treats that as success.

- [ ] **Step 2: Add the tab switch to the admin page**

In `src/app/(app)/admin/page.tsx`, add `import { InvitesPanel } from "@/components/admin/invites-panel";`. In `AdminBody`, add `const [tab, setTab] = useState<"applications" | "invites">("applications");`. Change the header subtitle to `Manage creator applications and invites`. Directly under `</header>`, add:

```tsx
      <div className="mt-6 flex gap-2" role="tablist">
        {(["applications", "invites"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={
              "px-3.5 py-1.5 rounded-full border text-[13px] font-semibold transition-colors " +
              (tab === t
                ? "bg-kelele-dark border-kelele-dark text-white"
                : "bg-white border-kelele-gray-border text-kelele-dark hover:bg-kelele-gray-light")
            }
          >
            {t === "applications" ? "Applications" : "Invites"}
          </button>
        ))}
      </div>
```

Wrap everything after that (stat cards, filters, list, `NotYetTemplate`) in `{tab === "applications" ? (<>...</>) : (<div className="mt-6"><InvitesPanel /></div>)}`.

- [ ] **Step 3: Build and commit**

Run: `npm run build && npm test`
Expected: both pass.

```bash
git add src/components/admin/invites-panel.tsx "src/app/(app)/admin/page.tsx"
git commit -m "Add an Invites tab to the admin page"
```

---

### Task 7: CMS contact address

**Files:**
- Modify: `scripts/cms-schema.mjs`, `src/cms/tags.ts`, `src/cms/tags.test.ts`, `src/cms/fetch.ts`, `src/cms/queries.ts`
- Create: `src/cms/site-settings.ts`

**Interfaces:**
- Produces: `getCreatorContactEmail(): Promise<string | null>`. It never throws, and returns null when the field is empty or the CMS cannot be reached. `TAG_SITE_SETTINGS = "cms:site-settings"`.

- [ ] **Step 1: Write the failing tag tests**

In `src/cms/tags.test.ts`, add to the `tagsForCollection` describe:

```ts
  it("maps site_settings to its own tag", () => {
    expect(tagsForCollection("site_settings")).toEqual(["cms:site-settings"]);
  });
```

Add to the `pathsForCollection` describe:

```ts
  it("revalidates the pages that show the creator contact", () => {
    expect(pathsForCollection("site_settings")).toEqual([
      { path: "/login" },
      { path: "/signup" },
      { path: "/apply" },
    ]);
  });
```

Add `"site_settings"` to the collection list in the existing loop at line 53.

Run: `npx vitest run src/cms/tags.test.ts`
Expected: FAIL on the new cases.

- [ ] **Step 2: Map the tag and paths**

In `src/cms/tags.ts`, add `export const TAG_SITE_SETTINGS = "cms:site-settings";`. Add `case "site_settings": return [TAG_SITE_SETTINGS];` to `tagsForCollection`. Add `case "site_settings": return [{ path: "/login" }, { path: "/signup" }, { path: "/apply" }];` to `pathsForCollection`.

Run: `npx vitest run src/cms/tags.test.ts`
Expected: PASS.

- [ ] **Step 3: Add the singleton to the schema script**

In `scripts/cms-schema.mjs`, add to `COLLECTIONS` after `about_page`:

```js
  {
    collection: "site_settings",
    meta: {
      singleton: true,
      icon: "settings",
      note: "Site-wide details. There is one row and saving it is live straight away.",
    },
    fields: [
      PRIMARY_KEY,
      textField("creator_contact_email", 1, {
        note: "Shown to creators who try to join without an invite. Leave empty to show no contact.",
      }),
    ],
  },
```

Then treat it exactly like `about_page` everywhere that name is special-cased:
- `WITH_STATUS`: exclude `site_settings` as well.
- `PREVIEW_TARGETS`: add `site_settings: "/login",`.
- `PUBLIC_PERMISSIONS`: add `permission("site_settings", "read", undefined, ["creator_contact_email"]),`. It is not in `WITH_STATUS`, so the published filter does not apply.
- `DELETABLE_COLLECTIONS`: exclude `site_settings`, for the same reason as `about_page`.
- Add "or site_settings" to the Content editor policy `description` where it lists what cannot be deleted, and add one sentence to the `about_page` permissions comment saying `site_settings` follows the same rule.

Check `textField` accepts a call with no `required` option and that `PRIMARY_KEY` works for a singleton, by reading how `about_page` is built.

- [ ] **Step 4: Read it on the site**

In `src/cms/fetch.ts`, change the set to `new Set(["about_page", "site_settings"])`. Update the comment above it to say both are singletons.

In `src/cms/queries.ts`, add:

```ts
export const SITE_SETTINGS_QUERY: CmsQuery = {
  collection: "site_settings",
  fields: ["creator_contact_email"],
};
```

`src/cms/site-settings.ts`:

```ts
import "server-only";
import { cmsFetch } from "./fetch";
import { SITE_SETTINGS_QUERY } from "./queries";
import { TAG_SITE_SETTINGS } from "./tags";

// The contact line is optional. An empty field or an unreachable CMS both
// mean no contact line, never a placeholder and never a broken page.
export async function getCreatorContactEmail(): Promise<string | null> {
  try {
    const row = await cmsFetch<{ creator_contact_email?: string | null } | null>({
      query: SITE_SETTINGS_QUERY,
      tags: [TAG_SITE_SETTINGS],
    });
    const value = row?.creator_contact_email?.trim();
    return value ? value : null;
  } catch (error) {
    console.error("Failed to fetch site settings from the CMS:", error);
    return null;
  }
}
```

These pages render per request, so the build-phase guard in `fetch.ts` does not apply. If `/login`, `/signup` or `/apply` turn out to be prerendered in the build output, add the same `isProductionBuildPhase()` rethrow that `legal-fetch.ts` uses.

- [ ] **Step 5: Apply the schema to staging and check it**

Run the schema script against staging the way the CMS README describes (staging admin credentials from `pass`, passed through the environment, never argv). Run it twice. The second run must report no changes.
Then run: `curl -s https://cms-staging.fikia.app/items/site_settings`
Expected: `{"data":...}` with `creator_contact_email` and no other field, answered without a token.

- [ ] **Step 6: Build, test and commit**

Run: `npm run build && npm test`

```bash
git add scripts/cms-schema.mjs src/cms
git commit -m "Add a CMS setting for the creator contact address"
```

---

### Task 8: The code screen, the invite note and sign-in return

**Files:**
- Create: `src/components/apply/invite-code-step.tsx`, `src/components/apply/invite-only-note.tsx`
- Modify: `src/components/apply/wizard.tsx`, `src/app/apply/page.tsx`
- Modify: `src/app/login/page.tsx`, `src/app/signup/page.tsx`, `src/components/auth/auth-screen.tsx`, `src/components/auth/finder-auth-card.tsx`, `src/components/auth/creator-landing-card.tsx`

**Interfaces:**
- Consumes: `POST /api/invites/redeem`, `GET /api/invites/grant` (Task 3). `REFUSAL_MESSAGES`, `normaliseInviteCode`, `formatInviteCode` (Task 1). `getCreatorContactEmail` (Task 7). `resolveRedirectTarget` from `src/lib/redirect-target.ts`.
- Produces:
  - `InviteOnlyNote({ contactEmail }: { contactEmail: string | null })`
  - `InviteCodeStep({ initialCode, contactEmail, onGranted, onClose })`
  - `ApplyWizard` gains props `inviteCode?: string` and `contactEmail?: string | null`.
  - `AuthScreen` and `FinderAuthCard` gain `next?: string`. `CreatorLandingCard` gains `contactEmail: string | null`.

- [ ] **Step 1: Write the note**

`src/components/apply/invite-only-note.tsx`:

```tsx
import { Info } from "lucide-react";

// No contact line at all while the CMS field is empty. A placeholder address
// would read as broken to the one person who needs it.
export function InviteOnlyNote({ contactEmail }: { contactEmail: string | null }) {
  return (
    <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-[10px] bg-kelele-pink-glow text-left">
      <Info size={18} className="text-kelele-pink shrink-0 mt-0.5" />
      <span className="text-[13px] text-kelele-pink-dark leading-relaxed">
        Creators join Kelele by invitation. If you were invited, use the code
        from your email.
        {contactEmail && (
          <>
            {" "}To ask about joining, email{" "}
            <a href={`mailto:${contactEmail}`} className="font-semibold underline">
              {contactEmail}
            </a>
            .
          </>
        )}
      </span>
    </div>
  );
}
```

- [ ] **Step 2: Write the code screen**

`src/components/apply/invite-code-step.tsx`. Match the wizard's `SignInRequired` layout exactly (same header, same `max-w-[480px]` white card, same pink button), so it reads as the first step of the same form.

```tsx
"use client";

import { useState } from "react";
import Image from "next/image";
import { KeyRound, Loader2, X } from "lucide-react";
import { auth } from "@/lib/firebase/client";
import { formatInviteCode, normaliseInviteCode, INVITE_CODE_LENGTH } from "@/lib/invites/code";
import { REFUSAL_MESSAGES } from "@/lib/invites/decide";
import { FieldLabel } from "@/components/ui/field-label";
import { InviteOnlyNote } from "./invite-only-note";

interface Props {
  initialCode: string;
  contactEmail: string | null;
  onGranted: () => void;
  onClose: () => void;
}

export function InviteCodeStep({ initialCode, contactEmail, onGranted, onClose }: Props) {
  const [code, setCode] = useState(initialCode);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const normalised = normaliseInviteCode(code);
    if (normalised.length !== INVITE_CODE_LENGTH) {
      setError("An invite code has 8 letters and numbers, like KMX7-H4QP.");
      return;
    }
    setChecking(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        setError("Your session has expired. Sign in again.");
        return;
      }
      const res = await fetch("/api/invites/redeem", {
        method: "POST",
        headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ code: normalised }),
      });
      if (res.ok) {
        onGranted();
        return;
      }
      if (res.status === 429) {
        setError(REFUSAL_MESSAGES["rate-limited"]);
        return;
      }
      const data = await res.json().catch(() => ({}));
      console.error("[invites] redeem refused", res.status, data);
      const reason = data.reason as keyof typeof REFUSAL_MESSAGES | undefined;
      setError(
        reason && REFUSAL_MESSAGES[reason]
          ? REFUSAL_MESSAGES[reason]
          : typeof data.error === "string"
            ? data.error
            : "We could not check your code just now. Please try again.",
      );
    } catch (err) {
      console.error("[invites] redeem request failed", err);
      setError("We could not reach the server. Check your connection and try again.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="min-h-screen bg-kelele-gray-light flex flex-col">
      <header className="bg-white border-b border-kelele-gray-border">
        <div className="mx-auto max-w-[720px] flex items-center gap-3 px-6 h-14">
          <button
            type="button"
            onClick={onClose}
            className="p-2 -ml-2 rounded-md text-kelele-gray-mid hover:bg-kelele-gray-light"
            aria-label="Close"
          >
            <X size={20} />
          </button>
          <Image src="/brand/k-empower-pos.png" alt="Kelele" width={100} height={40} className="h-10 w-auto object-contain" />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6">
        <form onSubmit={submit} className="w-full max-w-[480px] bg-white rounded-3xl p-8 flex flex-col items-center text-center">
          <div className="w-16 h-16 rounded-2xl bg-kelele-pink-glow flex items-center justify-center">
            <KeyRound size={28} className="text-kelele-pink" />
          </div>
          <h1 className="mt-6 font-heading font-bold text-2xl text-kelele-dark">Enter your invite code</h1>
          <p className="mt-3 text-sm text-kelele-gray-mid leading-relaxed">
            You will find it in your invitation email.
          </p>

          <div className="mt-6 w-full text-left">
            <FieldLabel htmlFor="invite-code">Invite code</FieldLabel>
            <input
              id="invite-code"
              autoFocus
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onBlur={() => {
                const n = normaliseInviteCode(code);
                if (n.length === INVITE_CODE_LENGTH) setCode(formatInviteCode(n));
              }}
              placeholder="KMX7-H4QP"
              className="mt-1.5 w-full rounded-[10px] border border-kelele-gray-border px-3 py-3 text-center font-mono text-lg tracking-widest uppercase"
            />
          </div>

          {error && (
            <p role="alert" className="mt-3 w-full text-left text-[13px] text-kelele-red">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={checking}
            className="mt-6 w-full py-3.5 rounded-[10px] bg-kelele-pink text-white font-semibold text-sm hover:bg-kelele-pink-dark disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {checking && <Loader2 size={16} className="animate-spin" />}
            Continue
          </button>

          <div className="mt-6 w-full">
            <InviteOnlyNote contactEmail={contactEmail} />
          </div>
        </form>
      </main>
    </div>
  );
}
```

- [ ] **Step 3: Gate the wizard**

In `src/components/apply/wizard.tsx`:

- Add `inviteCode?: string` and `contactEmail?: string | null` to `ApplyWizardProps` and to the destructuring.
- Add state: `const [grant, setGrant] = useState<"checking" | "granted" | "needed" | "error">(editMode ? "granted" : "checking");`
- Add an effect after the auth values, before any early return:

```tsx
  // Editing an existing profile never needs a code. A new application does,
  // unless this account already used one.
  useEffect(() => {
    if (editMode || authLoading || !isSignedIn || grant !== "checking") return;
    let cancelled = false;
    (async () => {
      try {
        const idToken = await auth.currentUser?.getIdToken();
        if (!idToken) throw new Error("No ID token");
        const res = await fetch("/api/invites/grant", {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
        const data = await res.json();
        if (!cancelled) setGrant(data.granted ? "granted" : "needed");
      } catch (err) {
        console.error("[invites] grant check failed", err);
        if (!cancelled) setGrant("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [editMode, authLoading, isSignedIn, grant]);
```

Setting `grant` back to `"checking"` is how the retry button starts a fresh check.

- After `if (!isSignedIn) return <SignInRequired onClose={onClose} />;` add:

```tsx
  if (!editMode && grant === "checking") return <AuthLoadingScreen />;
  if (!editMode && grant === "error") {
    return (
      <GrantCheckFailed onRetry={() => setGrant("checking")} onClose={onClose} />
    );
  }
  if (!editMode && grant === "needed") {
    return (
      <InviteCodeStep
        initialCode={inviteCode ?? ""}
        contactEmail={contactEmail ?? null}
        onGranted={() => setGrant("granted")}
        onClose={() => (onClose ? onClose() : router.push("/login"))}
      />
    );
  }
```

`GrantCheckFailed` is a small component next to `SignInRequired`. It uses the same card and header, the heading "We could not check your invite", the text "Check your connection and try again.", and a pink "Try again" button that calls `onRetry`.

- Make sure `useEffect` is imported, and that `auth` and `useRouter` are already in scope (they are, see the file's top). Also make sure `router` is defined in `ApplyWizard`. If it is not, add `const router = useRouter();`.

- Change `SignInRequired` to take `next: string`, and change its two links to `href={`/login?next=${encodeURIComponent(next)}`}` and `href={`/signup?next=${encodeURIComponent(next)}`}`. In `ApplyWizard`, pass `next={inviteCode ? `/apply?code=${inviteCode}` : "/apply"}`.

- [ ] **Step 4: Pass the code and contact from the page**

`src/app/apply/page.tsx`:

```tsx
import { ApplyWizard } from "@/components/apply/wizard";
import { getCreatorContactEmail } from "@/cms/site-settings";

export default async function ApplyPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string | string[] }>;
}) {
  const { code } = await searchParams;
  const inviteCode = typeof code === "string" ? code.slice(0, 32) : undefined;
  const contactEmail = await getCreatorContactEmail();
  return <ApplyWizard inviteCode={inviteCode} contactEmail={contactEmail} />;
}
```

- [ ] **Step 5: Sign-in return path**

`src/app/login/page.tsx` (do the same for `signup/page.tsx`, keeping its `initialView="finder" initialMode="signup"`):

```tsx
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthScreen } from "@/components/auth/auth-screen";
import { resolveRedirectTarget } from "@/lib/redirect-target";
import { getCreatorContactEmail } from "@/cms/site-settings";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next: rawNext } = await searchParams;
  const next = resolveRedirectTarget(typeof rawNext === "string" ? rawNext : null);
  const store = await cookies();
  if (store.get("__kelele_session")) {
    redirect(next);
  }
  const contactEmail = await getCreatorContactEmail();
  // Someone arriving with a next address is on their way somewhere, so skip
  // the finder or creator choice and show the sign-in form directly.
  return (
    <AuthScreen
      initialView={next === "/" ? "landing" : "finder"}
      initialMode="login"
      next={next}
      contactEmail={contactEmail}
    />
  );
}
```

`src/components/auth/auth-screen.tsx`: add `next?: string` and `contactEmail?: string | null` to `Props`, default `next = "/"` and `contactEmail = null`. Pass `next={next}` to `FinderAuthCard` and `contactEmail={contactEmail}` to `CreatorLandingCard`.

`src/components/auth/finder-auth-card.tsx`: add `next?: string` to `Props`, default `"/"`. Replace `router.replace("/");` after sign-in with `router.replace(next);`. Leave `handleGuest` going to `/`. The `next` value was already cleaned by `resolveRedirectTarget` on the server, so no second check is needed here. Add a one-line comment saying so.

- [ ] **Step 6: The creator card**

`src/components/auth/creator-landing-card.tsx`: add `contactEmail: string | null` to `Props`. Replace the subtitle paragraph text with "Creators join Kelele by invitation." Keep the vetted badge. Rename the button to "I have an invite code". It still goes to `/apply`. Under it, before "Looking to hire?", add `<div className="mt-4"><InviteOnlyNote contactEmail={contactEmail} /></div>`, importing it from `@/components/apply/invite-only-note`.

Grep the old strings afterwards, and confirm no other surface still renders them:
`grep -rn "Start Full Application\|Share your work and we" src`
Expected: no matches.

- [ ] **Step 7: Build, test, look at it, commit**

Run: `npm run build && npm test`
Expected: both pass.

Run `npm run dev` (it reads staging) and screenshot, at phone width (390) and desktop (1440):
- `/apply` signed out, which shows sign-in required
- `/apply?code=KMX7-H4QP` signed in without a grant, which shows the code screen with the code filled in
- a wrong code entered, which shows the error text under the field
- `/login`, then the creator card

Check the new screens against `SignInRequired` for matching layout and colours.

```bash
git add src
git commit -m "Ask for an invite code before a creator application"
```

---

### Task 9: Server config, rate limit, staging deploy and end-to-end checks

This task runs on the server and in a real browser. It needs SSH to `newvps`. If SSH still refuses, stop and ask the user to check `fail2ban-client status sshd`.

**Files:**
- Server only: `/root/kelele_web_next_staging/.env`, `/root/kelele_web_next/.env`, the two site vhosts under `/etc/nginx/sites-available/`, and the nginx `http` block file that holds the existing `limit_req_zone` lines.

- [ ] **Step 1: Staging env values**

Append to `/root/kelele_web_next_staging/.env` (compose `env_file: .env` passes every line into the container):

```
SITE_URL=https://genius-staging.fikia.app
INVITE_EMAIL_ALLOWLIST=<the test inbox the user names>
INVITE_SENDER_ADDRESS=<set when Azure exists>
AZURE_EMAIL_CONNECTION_STRING=<set when Azure exists, from pass kelele/azure/email-connection-string>
```

Until Azure exists, leave the last two lines out. Send then returns 503 "Invite email is not set up yet", which is the behaviour to check in Step 5.

Write the connection string with a heredoc fed from `pass` over ssh stdin, never as an argument. Then check the value landed by printing its length only: `docker exec <container> sh -c 'printf %s "$AZURE_EMAIL_CONNECTION_STRING" | wc -c'`.

- [ ] **Step 2: Rate limit on the redeem route**

Read the existing `limit_req_zone` lines first (`grep -rn limit_req_zone /etc/nginx`), and add a new zone beside them:

```
limit_req_zone $binary_remote_addr zone=kelele_invite_redeem:10m rate=5r/m;
```

In the staging vhost for `genius-staging.fikia.app`, add a location before the catch-all. Copy the `proxy_pass` and the proxy headers from the vhost's existing `location /` exactly. Keep the staging basic auth as it is there.

```
    location = /api/invites/redeem {
        limit_req zone=kelele_invite_redeem burst=5 nodelay;
        limit_req_status 429;
        # proxy_pass and headers copied from location / below
    }
```

Back up the vhost first, then run `nginx -t && nginx -s reload`. Never restart.

- [ ] **Step 3: Push to develop and wait for the staging deploy**

Run: `git push origin develop`, then watch the deploy workflow until it passes (`gh run watch`).

- [ ] **Step 4: Rules check again, against the deployed rules**

Run the Task 2 script again. Expected: all PASS, and the cleanup line.

- [ ] **Step 5: End to end on staging, in a real browser**

Use the seeded test admin and a fresh throwaway creator account. Delete every account, invite and grant made here at the end, and record what was deleted.

1. **Not configured:** without Azure values, Send shows "Invite email is not set up yet", and no invite row appears.
2. **Allow list:** with Azure values, sending to an address not on the list shows the allow-list message, and no row appears.
3. **Send:** sending to the allow-listed inbox shows the code once. The email arrives and the link opens `/apply?code=...`. The row shows Waiting. Screenshot the email.
4. **Signed-out path:** in a private window, open the link. Sign up. You land back on the code screen with the code filled in. Continue. The wizard opens. Submit an application. The admin list shows Used, with that account.
5. **Reuse:** a second fresh account enters the same code and sees "already been used".
6. **Cancel and expiry:** cancel a waiting invite, and its code shows "was cancelled". For expiry, set one staging invite's `expiresAt` to the past with the Admin SDK, then check it shows "has expired" and the list shows Expired.
7. **Race:** two accounts post the same new code to `/api/invites/redeem` at the same moment (two `curl` with `&`). Exactly one gets 200 and one grant exists.
8. **Rate limit, abuse half:** 20 fast wrong codes from one address, and 429s appear after the burst.
9. **Rate limit, normal-use half:** from a fresh address, a creator mistypes twice, then enters the right code and finishes the application. No 429. Count the real redeem calls in the nginx access log and write the number down.
10. **No invite:** `/login`, then the creator card, shows the note with no contact line. Set `creator_contact_email` in the staging CMS. The note shows the address after the publish callback, with no deploy.
11. **Existing applicant:** an account that applied before this change can still open and edit its application from its profile.
12. **Grant skip:** an account that used a code but did not submit reopens `/apply` and goes straight to the wizard.
13. **Direct write:** covered by the rules script, where a signed-in account without a grant is denied a creator create.

Write the outcomes to `.superpowers/sdd/2026-09-18-creator-invites/staging-results.md`, including anything not covered.

- [ ] **Step 6: Stop for the user**

Report the staging results, including what was not tested. Production needs, in this order, and only after the user says ship:

1. Production `.env`: `SITE_URL=https://genius.kelelecollective.org`, the Azure values, and NO allow list.
2. The rate limit zone and location on the production vhost, then `nginx -t && nginx -s reload`.
3. Merge `develop` into `main` and wait for the production deploy.
4. Deploy the rules: `npx firebase-tools deploy --only firestore:rules --project kelele-genius`.
5. The CMS schema script against production.
6. Verify with a read-only check only: `/login`, the creator card and `/apply` render, and a wrong code returns the right message. No test invite is sent on production. The first real invite, sent by the user, is the production email check.

---

## Not covered by this plan

- Delivery and spam placement outside the allow-listed test inbox.
- Directus sending its own mail through Azure SMTP.
- A request-an-invite form.
