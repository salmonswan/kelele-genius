# Invite Attempt Limit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow exactly five invite tries in any 60 seconds per address, counted by the app itself, and prove a request came through Front Door with a secret header.

**Architecture:** A pure rule decides from a list of times. A Firestore transaction applies it to one document per address, so every copy of the app shares one count. A small source module says where the caller's address may be read from, and refuses when it cannot be trusted. Front Door stays in front and keeps its own rough limit.

**Tech Stack:** Next.js 16 route handlers, firebase-admin 13 (Firestore transactions), vitest 4, the Firestore emulator, Bicep, Azure Front Door Standard rule sets, Azure Container Apps.

**Spec:** `docs/superpowers/specs/2026-10-02-invite-attempt-limit-design.md`

## Global Constraints

- Limit: 5 tries in any 60 seconds per address, shared by `/api/invites/check` and `/api/invites/redeem`.
- Setting `INVITE_SOURCE`: `front-door` on production, `ingress` on staging, unset only in local development.
- With `NODE_ENV=production` and `INVITE_SOURCE` unset or unknown, both routes answer 503.
- Header set by Front Door: `X-Origin-Secret`. App settings: `FRONT_DOOR_ORIGIN_SECRET` and the optional `FRONT_DOOR_ORIGIN_SECRET_PREVIOUS`.
- Vault entry: `front-door-origin-secret` in `kv-genius-prod-fikia`. Store entry: `pass kelele/azure/front-door-origin-secret`.
- Collection `inviteAttempts`. Fields `hits` (numbers, milliseconds) and `expiresAt` (ten minutes after the last admitted try).
- Over the limit: 429, body `{ "reason": "rate-limited" }`, header `Retry-After` in seconds.
- Count failed or source not configured: 503, body `{ "error": "We could not check your code just now. Please try again." }`. Never let a try through on failure.
- Log the first 12 characters of the key only. Never the address, never the code, never the secret.
- No Claude/AI/LLM references in commit messages, and no attribution trailers.
- Commit or push only when the owner asks. Every commit step below waits for that.
- Never change passwords, secrets or credentials without explicit instruction. Task 8 creates one secret and stops for the owner's go first.
- Never put a secret on a command line. Use a file in `/dev/shm` or a vault reference.
- No em dashes or en dashes in any text, code comment or commit message.
- Read `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md` before changing a route handler.
- Local development points at `kelele-genius-staging`. Never repoint it.
- Azure account `ewutung@fikia.ug`, subscription `db9ff67f-d735-4a59-803b-51516b5fb2a2`.
- All work happens on `develop`.

## Review Focus

- A caller on IPv6 gets a new address often. Two addresses in one /64 block must share one allowance. Test in Task 2.
- A header value arrives with a port or brackets (`1.2.3.4:5678`, `[2001:db8::1]:443`). It must still give the right key. Test in Task 2.
- A server is deployed without `INVITE_SOURCE`. It must refuse with 503 and must not open the routes. Test in Task 3.
- The secret is being changed. A request carrying the old value must still pass while the previous setting is present. Test in Task 3.
- The stored document is damaged (`hits` missing, or holding text). The count must treat it as empty and must not throw. Test in Task 4.

## Files

| File | Job |
|---|---|
| `src/lib/invites/attempt-limit.ts` (new) | The rule: given times and now, let in or refuse. Pure. |
| `src/lib/invites/client-key.ts` (new) | Turn a header value into one clean address, and an address into a key. Pure. |
| `src/lib/invites/source.ts` (new) | Decide whether the request's source is trusted, and return the address. Pure. |
| `src/lib/invites/attempts.ts` (new) | The Firestore transaction around the rule. |
| `src/lib/invites/gate.ts` (new) | Turn refusals into HTTP answers. The only file the routes import for this. |
| `src/lib/invites/front-door.ts`, `front-door.test.ts` (delete) | Replaced by `source.ts`. |
| `src/app/api/invites/check/route.ts`, `redeem/route.ts` (modify) | Call the gate. |
| `src/components/apply/join-as-creator.tsx` (modify) | Say the account exists when the limit hits after signup. |
| `vitest.config.ts`, `vitest.emulator.config.ts`, `firebase.json`, `package.json` | Emulator test wiring. |
| `deploy/azure/env/web.bicep`, `deploy/azure/deploy-web.sh` | The new settings on the app. |
| `deploy/azure/frontdoor.bicep`, `frontdoor.bicepparam`, `deploy-frontdoor.sh` | The header rule, and a readiness check. |
| `deploy/azure/put-secrets.sh` | The new vault entry, for a rebuild. |
| `firestore.indexes.json` | Cleanup of old count documents. |
| `scripts/check-invite-limit.sh` (new) | The live abuse test. |
| `AGENTS.md`, two spec files | The record. |

---

### Task 1: The rule

**Files:**
- Create: `src/lib/invites/attempt-limit.ts`
- Test: `src/lib/invites/attempt-limit.test.ts`

**Interfaces:**
- Produces: `ATTEMPT_LIMIT = 5`, `ATTEMPT_WINDOW_MS = 60_000`, and
  `decideAttempt(hits: number[], nowMs: number): AttemptDecision` where
  `AttemptDecision = { admit: true; hits: number[] } | { admit: false; retryAfterSeconds: number }`.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/invites/attempt-limit.test.ts
import { describe, expect, it } from "vitest";
import { ATTEMPT_LIMIT, ATTEMPT_WINDOW_MS, decideAttempt } from "./attempt-limit";

const T0 = 1_800_000_000_000;

function fill(start: number, gapMs: number): number[] {
  let hits: number[] = [];
  for (let i = 0; i < ATTEMPT_LIMIT; i++) {
    const decision = decideAttempt(hits, start + i * gapMs);
    if (!decision.admit) throw new Error(`try ${i + 1} was refused`);
    hits = decision.hits;
  }
  return hits;
}

describe("decideAttempt", () => {
  it("lets in the first five tries", () => {
    expect(fill(T0, 1000)).toEqual([T0, T0 + 1000, T0 + 2000, T0 + 3000, T0 + 4000]);
  });

  it("refuses the sixth try inside the window", () => {
    const hits = fill(T0, 1000);
    expect(decideAttempt(hits, T0 + 5000)).toEqual({ admit: false, retryAfterSeconds: 55 });
  });

  it("rounds the wait up, and never says zero", () => {
    const hits = fill(T0, 0);
    expect(decideAttempt(hits, T0 + ATTEMPT_WINDOW_MS - 1)).toEqual({
      admit: false,
      retryAfterSeconds: 1,
    });
  });

  it("lets in again once the oldest try is 60 seconds old", () => {
    const hits = fill(T0, 1000);
    const decision = decideAttempt(hits, T0 + ATTEMPT_WINDOW_MS);
    expect(decision).toEqual({
      admit: true,
      hits: [T0 + 1000, T0 + 2000, T0 + 3000, T0 + 4000, T0 + ATTEMPT_WINDOW_MS],
    });
  });

  it("never keeps more than five times", () => {
    let hits: number[] = [];
    for (let i = 0; i < 40; i++) {
      const decision = decideAttempt(hits, T0 + i * 20_000);
      if (decision.admit) hits = decision.hits;
      expect(hits.length).toBeLessThanOrEqual(ATTEMPT_LIMIT);
    }
  });

  it("does not care what order the stored times are in", () => {
    const hits = [T0 + 4000, T0, T0 + 2000, T0 + 1000, T0 + 3000];
    expect(decideAttempt(hits, T0 + 5000)).toEqual({ admit: false, retryAfterSeconds: 55 });
  });
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `npx vitest run src/lib/invites/attempt-limit.test.ts`
Expected: FAIL, cannot find `./attempt-limit`.

- [ ] **Step 3: Write the rule**

```ts
// src/lib/invites/attempt-limit.ts

// Five tries in any 60 seconds. Front Door has a limit of its own, but each
// of its servers counts alone, so at a number this small some tries slip
// past it. This rule is the one that holds.
export const ATTEMPT_LIMIT = 5;
export const ATTEMPT_WINDOW_MS = 60_000;

export type AttemptDecision =
  | { admit: true; hits: number[] }
  | { admit: false; retryAfterSeconds: number };

// hits holds the times of the tries already let in. A refused try is not
// added, so somebody who keeps trying is not pushed further back each time.
export function decideAttempt(hits: number[], nowMs: number): AttemptDecision {
  const live = hits.filter((t) => t > nowMs - ATTEMPT_WINDOW_MS).sort((a, b) => a - b);
  if (live.length >= ATTEMPT_LIMIT) {
    const frees = live[live.length - ATTEMPT_LIMIT] + ATTEMPT_WINDOW_MS;
    return { admit: false, retryAfterSeconds: Math.max(1, Math.ceil((frees - nowMs) / 1000)) };
  }
  return { admit: true, hits: [...live, nowMs] };
}
```

- [ ] **Step 4: Run it and see it pass**

Run: `npx vitest run src/lib/invites/attempt-limit.test.ts`
Expected: 6 passed.

- [ ] **Step 5: Commit, only with the owner's go**

```bash
git add src/lib/invites/attempt-limit.ts src/lib/invites/attempt-limit.test.ts
git commit -m "Decide an invite try from the times of the last five"
```

---

### Task 2: One address, one key

**Files:**
- Create: `src/lib/invites/client-key.ts`
- Test: `src/lib/invites/client-key.test.ts`

**Interfaces:**
- Produces: `canonicalAddress(raw: string | null | undefined): string | null` and
  `attemptKey(address: string): string` (64 hex characters).

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/invites/client-key.test.ts
import { describe, expect, it } from "vitest";
import { attemptKey, canonicalAddress } from "./client-key";

describe("canonicalAddress", () => {
  it("keeps an IPv4 address as it is", () => {
    expect(canonicalAddress("203.0.113.7")).toBe("203.0.113.7");
    expect(canonicalAddress("  203.0.113.7 ")).toBe("203.0.113.7");
  });

  it("drops a port", () => {
    expect(canonicalAddress("203.0.113.7:51544")).toBe("203.0.113.7");
    expect(canonicalAddress("[2001:db8:1:2::9]:443")).toBe("2001:db8:1:2::/64");
  });

  // One home or one phone holds a whole /64 and moves around inside it.
  it("cuts IPv6 to its first 64 bits", () => {
    expect(canonicalAddress("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe("2001:db8:1:2::/64");
    expect(canonicalAddress("2001:db8:1:2::1")).toBe("2001:db8:1:2::/64");
    expect(canonicalAddress("2001:DB8:1:2:ffff:ffff:ffff:ffff")).toBe("2001:db8:1:2::/64");
    expect(canonicalAddress("2001:db8:1:3::1")).toBe("2001:db8:1:3::/64");
    expect(canonicalAddress("::1")).toBe("0:0:0:0::/64");
  });

  it("drops an IPv6 zone", () => {
    expect(canonicalAddress("fe80::1%eth0")).toBe("fe80:0:0:0::/64");
  });

  it("turns IPv4 written as IPv6 back into IPv4", () => {
    expect(canonicalAddress("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(canonicalAddress("::ffff:cb00:7107")).toBe("203.0.113.7");
  });

  it("refuses anything that is not an address", () => {
    expect(canonicalAddress(null)).toBeNull();
    expect(canonicalAddress(undefined)).toBeNull();
    expect(canonicalAddress("")).toBeNull();
    expect(canonicalAddress("unknown")).toBeNull();
    expect(canonicalAddress("203.0.113")).toBeNull();
    expect(canonicalAddress("203.0.113.7, 198.51.100.2")).toBeNull();
  });
});

describe("attemptKey", () => {
  it("is 64 hex characters and safe as a document name", () => {
    expect(attemptKey("203.0.113.7")).toMatch(/^[0-9a-f]{64}$/);
    expect(attemptKey("2001:db8:1:2::/64")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("gives the same key for the same address and a different one otherwise", () => {
    expect(attemptKey("203.0.113.7")).toBe(attemptKey("203.0.113.7"));
    expect(attemptKey("203.0.113.7")).not.toBe(attemptKey("203.0.113.8"));
  });
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `npx vitest run src/lib/invites/client-key.test.ts`
Expected: FAIL, cannot find `./client-key`.

- [ ] **Step 3: Write the module**

```ts
// src/lib/invites/client-key.ts
import { createHash } from "node:crypto";
import { isIP } from "node:net";

// Only called on text that isIP has already accepted as IPv6.
function v6Groups(addr: string): number[] {
  let text = addr;
  const lastColon = text.lastIndexOf(":");
  const tail = text.slice(lastColon + 1);
  if (tail.includes(".")) {
    const [a, b, c, d] = tail.split(".").map(Number);
    text = `${text.slice(0, lastColon + 1)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head, rest] = text.split("::");
  const left = head ? head.split(":") : [];
  const right = rest ? rest.split(":") : [];
  const fill = text.includes("::") ? 8 - left.length - right.length : 0;
  return [...left, ...Array<string>(fill).fill("0"), ...right].map((g) => parseInt(g, 16));
}

// One address in, one spelling out, or null when it is not an address.
// A whole list ("a, b") is refused on purpose: the caller picks the one
// value it trusts before asking.
export function canonicalAddress(raw: string | null | undefined): string | null {
  let text = (raw ?? "").trim();
  if (text.startsWith("[")) {
    const close = text.indexOf("]");
    if (close === -1) return null;
    text = text.slice(1, close);
  } else if (/^\d+\.\d+\.\d+\.\d+:\d+$/.test(text)) {
    text = text.slice(0, text.lastIndexOf(":"));
  }
  const zone = text.indexOf("%");
  if (zone !== -1) text = text.slice(0, zone);

  const kind = isIP(text);
  if (kind === 4) return text;
  if (kind !== 6) return null;

  const g = v6Groups(text);
  const mapped = g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0xffff;
  if (mapped) return `${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`;
  // The first 64 bits. One household or one phone holds the whole block and
  // changes the rest at will, so the rest cannot tell two callers apart.
  return `${g.slice(0, 4).map((n) => n.toString(16)).join(":")}::/64`;
}

// The document name. A hash keeps raw addresses out of the database. It is
// not strong privacy: every IPv4 address could be tried in an afternoon.
export function attemptKey(address: string): string {
  return createHash("sha256").update(address).digest("hex");
}
```

- [ ] **Step 4: Run it and see it pass**

Run: `npx vitest run src/lib/invites/client-key.test.ts`
Expected: 8 passed.

- [ ] **Step 5: Commit, only with the owner's go**

```bash
git add src/lib/invites/client-key.ts src/lib/invites/client-key.test.ts
git commit -m "Give each caller one key, whatever way its address is written"
```

---

### Task 3: Where the request came from

**Files:**
- Create: `src/lib/invites/source.ts`
- Test: `src/lib/invites/source.test.ts`

**Interfaces:**
- Consumes: `canonicalAddress` from Task 2.
- Produces: `inviteSource(req: Request, env: Record<string, string | undefined>): InviteSource` where
  `InviteSource = { ok: true; address: string } | { ok: false; status: 404 | 503; why: string }`.

- [ ] **Step 1: Write the failing test**

The secret values here are made up for the test. They are not real.

```ts
// src/lib/invites/source.test.ts
import { describe, expect, it } from "vitest";
import { inviteSource } from "./source";

const SECRET = "test-only-current-value";
const OLD = "test-only-previous-value";
const FD = { NODE_ENV: "production", INVITE_SOURCE: "front-door", FRONT_DOOR_ORIGIN_SECRET: SECRET };

function request(headers: Record<string, string> = {}): Request {
  return new Request("https://genius.kelelecollective.org/api/invites/check", {
    method: "POST",
    headers,
  });
}

describe("inviteSource, front-door", () => {
  it("accepts the right secret and reads the address Front Door saw", () => {
    const req = request({ "x-origin-secret": SECRET, "x-azure-socketip": "203.0.113.7" });
    expect(inviteSource(req, FD)).toEqual({ ok: true, address: "203.0.113.7" });
  });

  // The case the proof exists for: somebody found the container app's own
  // address and is calling it directly.
  it("answers 404 with no secret header", () => {
    const got = inviteSource(request({ "x-azure-socketip": "203.0.113.7" }), FD);
    expect(got).toMatchObject({ ok: false, status: 404 });
  });

  it("answers 404 for a wrong secret", () => {
    const req = request({ "x-origin-secret": "guess", "x-azure-socketip": "203.0.113.7" });
    expect(inviteSource(req, FD)).toMatchObject({ ok: false, status: 404 });
  });

  // The Front Door id is public. It used to be the whole proof.
  it("does not accept the Front Door id in place of the secret", () => {
    const req = request({
      "x-azure-fdid": "8f1b9d2e-0c44-4a77-9a3e-6b5f1d8c2a10",
      "x-azure-socketip": "203.0.113.7",
    });
    expect(inviteSource(req, FD)).toMatchObject({ ok: false, status: 404 });
  });

  it("accepts the previous secret while one is set", () => {
    const req = request({ "x-origin-secret": OLD, "x-azure-socketip": "203.0.113.7" });
    expect(inviteSource(req, FD)).toMatchObject({ ok: false, status: 404 });
    expect(inviteSource(req, { ...FD, FRONT_DOOR_ORIGIN_SECRET_PREVIOUS: OLD })).toEqual({
      ok: true,
      address: "203.0.113.7",
    });
  });

  it("does not treat an empty previous secret as a match for an empty header", () => {
    const got = inviteSource(request({ "x-azure-socketip": "203.0.113.7" }), {
      ...FD,
      FRONT_DOOR_ORIGIN_SECRET_PREVIOUS: "  ",
    });
    expect(got).toMatchObject({ ok: false, status: 404 });
  });

  it("answers 503 when the mode is front-door and no secret is configured", () => {
    const env = { NODE_ENV: "production", INVITE_SOURCE: "front-door" };
    expect(inviteSource(request({ "x-origin-secret": "" }), env)).toMatchObject({
      ok: false,
      status: 503,
    });
  });

  it("answers 503 when Front Door sent no usable address", () => {
    expect(inviteSource(request({ "x-origin-secret": SECRET }), FD)).toMatchObject({
      ok: false,
      status: 503,
    });
  });

  it("ignores X-Forwarded-For, which the caller controls", () => {
    const req = request({
      "x-origin-secret": SECRET,
      "x-azure-socketip": "203.0.113.7",
      "x-forwarded-for": "198.51.100.2",
    });
    expect(inviteSource(req, FD)).toEqual({ ok: true, address: "203.0.113.7" });
  });
});

describe("inviteSource, ingress", () => {
  const env = { NODE_ENV: "production", INVITE_SOURCE: "ingress" };

  // Container Apps adds the real caller at the end. Everything before it is
  // whatever the caller chose to send.
  it("uses only the last forwarded address", () => {
    const req = request({ "x-forwarded-for": "198.51.100.2, 203.0.113.7" });
    expect(inviteSource(req, env)).toEqual({ ok: true, address: "203.0.113.7" });
  });

  it("ignores X-Azure-SocketIP, which no Front Door sets here", () => {
    const req = request({ "x-forwarded-for": "203.0.113.7", "x-azure-socketip": "198.51.100.2" });
    expect(inviteSource(req, env)).toEqual({ ok: true, address: "203.0.113.7" });
  });

  it("answers 503 with no forwarded address", () => {
    expect(inviteSource(request(), env)).toMatchObject({ ok: false, status: 503 });
  });
});

describe("inviteSource, not configured", () => {
  it("uses one fixed key in local development", () => {
    expect(inviteSource(request(), { NODE_ENV: "development" })).toEqual({
      ok: true,
      address: "local",
    });
  });

  // A deployed server that forgot the setting must not open the routes.
  it("answers 503 on a deployed server with the setting missing", () => {
    expect(inviteSource(request(), { NODE_ENV: "production" })).toMatchObject({
      ok: false,
      status: 503,
    });
    expect(inviteSource(request(), { NODE_ENV: "production", INVITE_SOURCE: " " })).toMatchObject({
      ok: false,
      status: 503,
    });
  });

  it("answers 503 for a value it does not know, everywhere", () => {
    expect(inviteSource(request(), { NODE_ENV: "development", INVITE_SOURCE: "frontdoor" })).toMatchObject({
      ok: false,
      status: 503,
    });
  });

  it("never puts a secret in the reason it gives", () => {
    const req = request({ "x-origin-secret": "guess" });
    const got = inviteSource(req, FD);
    expect(JSON.stringify(got)).not.toContain(SECRET);
    expect(JSON.stringify(got)).not.toContain("guess");
  });
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `npx vitest run src/lib/invites/source.test.ts`
Expected: FAIL, cannot find `./source`.

- [ ] **Step 3: Write the module**

```ts
// src/lib/invites/source.ts
import { createHash, timingSafeEqual } from "node:crypto";
import { canonicalAddress } from "./client-key";

// The invite limit is counted per address, so the address has to come from
// something the caller cannot write. Which header that is depends on what
// sits in front of the app, and INVITE_SOURCE says which:
//
//   front-door  Production. Front Door overwrites X-Origin-Secret on every
//               request it forwards, so a matching value proves the request
//               came through it, and X-Azure-SocketIP is then the address
//               Front Door itself saw. The Front Door id is NOT proof: it is
//               public, and anyone calling the container app's own address
//               can send it.
//   ingress     Staging. Nothing sits in front, so Container Apps sees the
//               caller and adds that address to the END of X-Forwarded-For.
//               Only the last value is its own.
//   (unset)     Local development only.
//
// There is no value that means "open". A deployed server with the setting
// missing refuses, because the old guard treated missing as allowed and that
// is how a forgotten line would have removed the limit without a word.
export type InviteSource =
  | { ok: true; address: string }
  | { ok: false; status: 404 | 503; why: string };

// Hashing first makes both sides the same length, which timingSafeEqual
// needs, and keeps the comparison time from depending on the value.
function same(seen: string, expected: string): boolean {
  const a = createHash("sha256").update(seen).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

function fromHeader(value: string | null | undefined, name: string): InviteSource {
  const address = canonicalAddress(value);
  if (!address) return { ok: false, status: 503, why: `${name} held no usable address` };
  return { ok: true, address };
}

export function inviteSource(
  req: Request,
  env: Record<string, string | undefined>,
): InviteSource {
  const mode = (env.INVITE_SOURCE ?? "").trim();

  if (mode === "front-door") {
    const current = (env.FRONT_DOOR_ORIGIN_SECRET ?? "").trim();
    if (current.length === 0) {
      return { ok: false, status: 503, why: "INVITE_SOURCE is front-door but FRONT_DOOR_ORIGIN_SECRET is empty" };
    }
    const previous = (env.FRONT_DOOR_ORIGIN_SECRET_PREVIOUS ?? "").trim();
    const seen = req.headers.get("x-origin-secret") ?? "";
    const matches = same(seen, current) || (previous.length > 0 && same(seen, previous));
    if (!matches) return { ok: false, status: 404, why: "no matching origin secret" };
    return fromHeader(req.headers.get("x-azure-socketip"), "X-Azure-SocketIP");
  }

  if (mode === "ingress") {
    const chain = (req.headers.get("x-forwarded-for") ?? "").split(",");
    return fromHeader(chain[chain.length - 1], "X-Forwarded-For");
  }

  if (mode.length === 0 && env.NODE_ENV !== "production") {
    return { ok: true, address: "local" };
  }
  return {
    ok: false,
    status: 503,
    why: mode.length === 0 ? "INVITE_SOURCE is not set" : "INVITE_SOURCE holds a value this app does not know",
  };
}
```

- [ ] **Step 4: Run it and see it pass**

Run: `npx vitest run src/lib/invites/source.test.ts`
Expected: 16 passed.

- [ ] **Step 5: Commit, only with the owner's go**

```bash
git add src/lib/invites/source.ts src/lib/invites/source.test.ts
git commit -m "Prove a request came through Front Door with a secret, not its public id"
```

---

### Task 4: The shared count

**Files:**
- Create: `src/lib/invites/attempts.ts`
- Create: `src/lib/invites/attempts.emulator.test.ts`
- Create: `vitest.emulator.config.ts`
- Modify: `vitest.config.ts`, `firebase.json`, `package.json`

**Interfaces:**
- Consumes: `decideAttempt`, `ATTEMPT_LIMIT` from Task 1.
- Produces: `admitAttempt(db: Firestore, key: string, nowMs: number): Promise<Admission>` where
  `Admission = { admitted: true; count: number } | { admitted: false; count: number; retryAfterSeconds: number }`.

`attempts.ts` does not import `server-only`. That package throws outside a
Next server build, which would stop the emulator test loading the file.
`gate.ts` in Task 5 carries the import.

- [ ] **Step 1: Wire the emulator**

`firebase.json` becomes:

```json
{
  "firestore": {
    "rules": "firestore.rules",
    "indexes": "firestore.indexes.json"
  },
  "storage": {
    "rules": "storage.rules"
  },
  "emulators": {
    "firestore": {
      "port": 8080
    },
    "ui": {
      "enabled": false
    }
  }
}
```

In `vitest.config.ts`, change the `test` block to:

```ts
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "scripts/**/*.test.mjs"],
    // These need the Firestore emulator. npm run test:emulator runs them.
    exclude: ["**/node_modules/**", "**/*.emulator.test.ts"],
  },
```

Create `vitest.emulator.config.ts`:

```ts
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Tests that need a real Firestore transaction. Run through
// `npm run test:emulator`, which starts the emulator under a demo- project
// id, so nothing here can reach a real project.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.emulator.test.ts"],
  },
});
```

In `package.json`, add after the `"test"` line:

```json
    "test:emulator": "npx firebase-tools emulators:exec --only firestore --project demo-genius \"vitest run --config vitest.emulator.config.ts\"",
```

`npx firebase-tools` is how this project already runs the Firebase tool
(see AGENTS.md). Do not add it to `package.json` as a dependency: it is
large and the Docker build would install it for nothing.

- [ ] **Step 2: Write the failing test**

```ts
// src/lib/invites/attempts.emulator.test.ts
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteApp, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { admitAttempt } from "./attempts";

const T0 = 1_800_000_000_000;
let app: App;
let db: Firestore;

beforeAll(() => {
  // Without this the Admin SDK would look for real credentials and a real
  // project. Refuse outright rather than find one.
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error("No emulator. Run this with: npm run test:emulator");
  }
  app = initializeApp({ projectId: "demo-genius" }, `attempts-${randomUUID()}`);
  db = getFirestore(app);
});

afterAll(async () => {
  await deleteApp(app);
});

describe("admitAttempt", () => {
  it("lets in five and refuses the sixth", async () => {
    const key = randomUUID();
    for (let i = 0; i < 5; i++) {
      expect(await admitAttempt(db, key, T0 + i)).toEqual({ admitted: true, count: i + 1 });
    }
    expect(await admitAttempt(db, key, T0 + 5)).toEqual({
      admitted: false,
      count: 5,
      retryAfterSeconds: 60,
    });
  });

  // The whole reason the count lives in a transaction. Twenty tries landing
  // together must not each read "four so far" and all walk in.
  it("never lets in more than five when twenty arrive at once", async () => {
    const key = randomUUID();
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, (_, i) => admitAttempt(db, key, T0 + i)),
    );
    const admitted = results.filter((r) => r.status === "fulfilled" && r.value.admitted).length;
    expect(admitted).toBeGreaterThanOrEqual(1);
    expect(admitted).toBeLessThanOrEqual(5);

    const stored = (await db.collection("inviteAttempts").doc(key).get()).data();
    expect(stored?.hits).toHaveLength(admitted);

    // Top up one at a time. The total let in must stop at exactly five.
    let total = admitted;
    for (let i = 0; i < 10; i++) {
      if ((await admitAttempt(db, key, T0 + 100 + i)).admitted) total++;
    }
    expect(total).toBe(5);
  });

  it("keeps two addresses apart", async () => {
    const a = randomUUID();
    const b = randomUUID();
    for (let i = 0; i < 5; i++) await admitAttempt(db, a, T0 + i);
    expect((await admitAttempt(db, a, T0 + 10)).admitted).toBe(false);
    expect(await admitAttempt(db, b, T0 + 10)).toEqual({ admitted: true, count: 1 });
  });

  it("lets in again once the window has passed", async () => {
    const key = randomUUID();
    for (let i = 0; i < 5; i++) await admitAttempt(db, key, T0);
    expect((await admitAttempt(db, key, T0 + 59_999)).admitted).toBe(false);
    expect(await admitAttempt(db, key, T0 + 60_000)).toEqual({ admitted: true, count: 1 });
  });

  it("writes nothing for a refused try", async () => {
    const key = randomUUID();
    for (let i = 0; i < 5; i++) await admitAttempt(db, key, T0 + i);
    const before = (await db.collection("inviteAttempts").doc(key).get()).data();
    await admitAttempt(db, key, T0 + 50);
    const after = (await db.collection("inviteAttempts").doc(key).get()).data();
    expect(after).toEqual(before);
  });

  it("sets the cleanup time ten minutes after the last try let in", async () => {
    const key = randomUUID();
    await admitAttempt(db, key, T0);
    const stored = (await db.collection("inviteAttempts").doc(key).get()).data();
    expect(stored?.expiresAt.toMillis()).toBe(T0 + 600_000);
  });

  it("treats a damaged document as empty", async () => {
    const key = randomUUID();
    await db.collection("inviteAttempts").doc(key).set({ hits: "not a list" });
    expect(await admitAttempt(db, key, T0)).toEqual({ admitted: true, count: 1 });

    const other = randomUUID();
    await db.collection("inviteAttempts").doc(other).set({ hits: [T0, "x", null, T0 + 1] });
    expect(await admitAttempt(db, other, T0 + 2)).toEqual({ admitted: true, count: 3 });
  });
});
```

- [ ] **Step 3: Run it and see it fail**

Run: `npm run test:emulator`
Expected: FAIL, cannot find `./attempts`. The first run downloads the emulator.

- [ ] **Step 4: Write the count**

```ts
// src/lib/invites/attempts.ts
import { Timestamp, type Firestore } from "firebase-admin/firestore";
import { ATTEMPT_WINDOW_MS, decideAttempt } from "./attempt-limit";

const CLEANUP_AFTER_MS = 10 * 60_000;

export type Admission =
  | { admitted: true; count: number }
  | { admitted: false; count: number; retryAfterSeconds: number };

// One document per address, read and written in one transaction, so every
// copy of the app counts against the same number. Two tries that arrive
// together are run one after the other by Firestore. If it gives up under
// heavy contention it throws, and the caller refuses the try: a failure
// here never lets anyone in.
//
// The database and the clock are arguments so a test can use the emulator
// and move time itself.
export async function admitAttempt(db: Firestore, key: string, nowMs: number): Promise<Admission> {
  const ref = db.collection("inviteAttempts").doc(key);
  return db.runTransaction(async (tx) => {
    const stored: unknown = (await tx.get(ref)).data()?.hits;
    const hits = Array.isArray(stored)
      ? stored.filter((t): t is number => typeof t === "number" && Number.isFinite(t))
      : [];
    const decision = decideAttempt(hits, nowMs);
    if (!decision.admit) {
      const live = hits.filter((t) => t > nowMs - ATTEMPT_WINDOW_MS).length;
      return { admitted: false, count: live, retryAfterSeconds: decision.retryAfterSeconds };
    }
    // expiresAt is for the time-to-live cleanup only. The limit does not
    // depend on the cleanup ever running.
    tx.set(ref, {
      hits: decision.hits,
      expiresAt: Timestamp.fromMillis(nowMs + CLEANUP_AFTER_MS),
    });
    return { admitted: true, count: decision.hits.length };
  });
}
```

- [ ] **Step 5: Run both suites**

Run: `npm run test:emulator`
Expected: 7 passed.

Run: `npm test`
Expected: all pass, and the emulator file is not in the list.

- [ ] **Step 6: Commit, only with the owner's go**

```bash
git add src/lib/invites/attempts.ts src/lib/invites/attempts.emulator.test.ts \
  vitest.config.ts vitest.emulator.config.ts firebase.json package.json
git commit -m "Count invite tries in one Firestore document per address"
```

---

### Task 5: Put it in the two routes

**Files:**
- Create: `src/lib/invites/gate.ts`
- Modify: `src/app/api/invites/check/route.ts`, `src/app/api/invites/redeem/route.ts`
- Modify: `src/components/apply/join-as-creator.tsx:152-155`
- Delete: `src/lib/invites/front-door.ts`, `src/lib/invites/front-door.test.ts`

**Interfaces:**
- Consumes: `inviteSource` (Task 3), `attemptKey` (Task 2), `admitAttempt` (Task 4).
- Produces: `refuseSource(source): NextResponse` and `countAttempt(address: string): Promise<NextResponse | null>`.

- [ ] **Step 1: Read the route handler doc**

Read `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md`.
Confirm that a handler receives a standard `Request` and may return
`NextResponse.json(body, { status, headers })`. If the doc says otherwise,
stop and report.

- [ ] **Step 2: Write the gate**

```ts
// src/lib/invites/gate.ts
import "server-only";
import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { admitAttempt } from "./attempts";
import { attemptKey } from "./client-key";
import type { InviteSource } from "./source";

const BUSY = "We could not check your code just now. Please try again.";

// A request that did not come the trusted way gets the same 404 a missing
// page would, so the container app's own address gives nothing away. A
// server that is set up wrong says so in the log and answers 503.
export function refuseSource(source: Extract<InviteSource, { ok: false }>): NextResponse {
  if (source.status === 404) {
    return NextResponse.json({ reason: "unknown" }, { status: 404 });
  }
  console.error(`[invites] source refused: ${source.why}`);
  return NextResponse.json({ error: BUSY }, { status: 503 });
}

// Null means the try may go on. Anything else is the answer to send.
// The log line is what the normal-use test counts, so it names the key's
// first characters, never the address and never the code.
export async function countAttempt(address: string): Promise<NextResponse | null> {
  const key = attemptKey(address);
  try {
    const result = await admitAttempt(adminDb, key, Date.now());
    console.log(
      `[invites] attempt key=${key.slice(0, 12)} ${result.admitted ? "admitted" : "refused"} n=${result.count}`,
    );
    if (result.admitted) return null;
    return NextResponse.json(
      { reason: "rate-limited" },
      { status: 429, headers: { "Retry-After": String(result.retryAfterSeconds) } },
    );
  } catch (err) {
    console.error(`[invites] attempt count failed key=${key.slice(0, 12)}`, err);
    return NextResponse.json({ error: BUSY }, { status: 503 });
  }
}
```

- [ ] **Step 3: Change the check route**

`src/app/api/invites/check/route.ts` becomes:

```ts
import { NextResponse } from "next/server";
import { checkInvite } from "@/lib/invites/server";
import { inviteSource } from "@/lib/invites/source";
import { countAttempt, refuseSource } from "@/lib/invites/gate";

export const runtime = "nodejs";

// No sign-in needed. The person checking a code has no account yet, so
// this route only reads the invite and never writes it.
export async function POST(req: Request) {
  const source = inviteSource(req, process.env);
  if (!source.ok) return refuseSource(source);

  let code: unknown;
  try {
    ({ code } = await req.json());
  } catch {
    return NextResponse.json({ reason: "unknown" }, { status: 400 });
  }
  if (typeof code !== "string") {
    return NextResponse.json({ reason: "unknown" }, { status: 400 });
  }

  // Counted only once there is a code to try. A broken body costs no
  // database work, so it uses none of the allowance.
  const refused = await countAttempt(source.address);
  if (refused) return refused;

  try {
    const result = await checkInvite(code);
    if (!result.ok) {
      return NextResponse.json({ reason: result.reason }, { status: 400 });
    }
    return NextResponse.json({ valid: true });
  } catch (err) {
    console.error("[invites] check failed", err);
    return NextResponse.json(
      { error: "We could not check your code just now. Please try again." },
      { status: 500 },
    );
  }
}
```

- [ ] **Step 4: Change the redeem route**

`src/app/api/invites/redeem/route.ts` becomes:

```ts
import { NextResponse } from "next/server";
import { verifyBearer } from "@/lib/auth/verify-request";
import { redeemInvite } from "@/lib/invites/server";
import { inviteSource } from "@/lib/invites/source";
import { countAttempt, refuseSource } from "@/lib/invites/gate";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const source = inviteSource(req, process.env);
  if (!source.ok) return refuseSource(source);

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

  // The same allowance as the check route, on purpose: both try a code.
  const refused = await countAttempt(source.address);
  if (refused) return refused;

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

- [ ] **Step 5: Remove the old guard**

```bash
git rm src/lib/invites/front-door.ts src/lib/invites/front-door.test.ts
grep -rn "front-door\"\|cameThroughFrontDoor\|FRONT_DOOR_ID" src
```

Expected: the grep prints nothing.

- [ ] **Step 6: Fix the message after signup**

In `src/components/apply/join-as-creator.tsx`, replace:

```tsx
      if (redeemRes.status === 429) {
        toast.error(REFUSAL_MESSAGES["rate-limited"]);
        return;
      }
```

with:

```tsx
      if (redeemRes.status === 429) {
        // The account exists by now, and the plain "too many tries" line
        // would leave the person thinking nothing was made.
        toast.error(
          "Your account was created, but there were too many tries. Wait a minute, then enter your code below.",
        );
        return;
      }
```

Then check `REFUSAL_MESSAGES` is still used in that file:

Run: `grep -n "REFUSAL_MESSAGES" src/components/apply/join-as-creator.tsx`
Expected: at least the import and the check branch.

- [ ] **Step 7: Check types, tests and the real build**

Run: `npx tsc --noEmit`
Expected: no output, exit 0. It was clean before this work.

Run: `npm test`
Expected: all pass. The count drops by the 5 old guard tests and rises by the new ones.

Run: `npm run build`
Expected: the build finishes, and lists `/api/invites/check` and `/api/invites/redeem`.

- [ ] **Step 8: Try it for real on this machine**

Local development writes to the `kelele-genius-staging` project. That is the
staging database, so one small count document there is acceptable. It is
keyed on the word `local`.

Start the server in the background: `npm run dev`

Then, six times:

```bash
for i in 1 2 3 4 5 6; do
  curl -s -o /dev/null -w "%{http_code} " -X POST http://localhost:3000/api/invites/check \
    -H 'Content-Type: application/json' -d '{"code":"ZZZZ-ZZZZ"}'
done; echo
```

Expected: `400 400 400 400 400 429`.

Then the things that must not be refused or counted:

```bash
curl -s -i -X POST http://localhost:3000/api/invites/check \
  -H 'Content-Type: application/json' -d '{}' | head -1
curl -s -i -X POST http://localhost:3000/api/invites/check \
  -H 'Content-Type: application/json' -d '{"code":"ZZZZ-ZZZZ"}' | grep -i -E "^HTTP|retry-after"
```

Expected: the first is `400` even while over the limit, because an empty
body is turned away before the count. The second is `429` with a
`retry-after` line.

Read the server output and confirm six lines starting `[invites] attempt
key=`, five `admitted` and one or more `refused`, with no address in them.

Stop the server. Delete the `local` document from staging:

```bash
node --env-file=.env.local -e '
const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { createHash } = require("node:crypto");
const sa = JSON.parse(require("node:fs").readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT_PATH, "utf-8"));
if (sa.project_id !== "kelele-genius-staging") { console.error("not staging, refusing"); process.exit(2); }
initializeApp({ credential: cert(sa) });
const id = createHash("sha256").update("local").digest("hex");
getFirestore().collection("inviteAttempts").doc(id).delete().then(() => console.log("deleted", id.slice(0, 12)));
'
```

- [ ] **Step 9: Commit, only with the owner's go**

```bash
git add src/lib/invites/gate.ts src/app/api/invites/check/route.ts \
  src/app/api/invites/redeem/route.ts src/components/apply/join-as-creator.tsx
git commit -m "Hold the invite routes to five tries a minute, counted by the app"
```

---

### Task 6: Deploy templates and the record

Nothing in this task changes anything in Azure. It edits files and compiles
them.

**Files:**
- Modify: `deploy/azure/env/web.bicep`, `deploy/azure/deploy-web.sh`
- Modify: `deploy/azure/frontdoor.bicep`, `deploy/azure/deploy-frontdoor.sh`
- Create: `deploy/azure/frontdoor.bicepparam`
- Modify: `deploy/azure/put-secrets.sh`, `firestore.indexes.json`
- Create: `scripts/check-invite-limit.sh`
- Modify: `AGENTS.md`, `docs/superpowers/specs/2026-09-25-azure-migration-design.md`, `docs/superpowers/specs/2026-09-18-creator-invites-design.md`

- [ ] **Step 1: The app's settings, in `web.bicep`**

Replace the `frontDoorId` parameter (the `@description('Set on production
only, once Front Door is in front...` line and the `param` under it) with:

```bicep
@description('How the invite routes learn who is calling. front-door needs front-door-origin-secret in the vault.')
@allowed([ 'front-door', 'ingress' ])
param inviteSource string

@description('True only while the origin secret is being changed, so the app accepts the old value and the new one.')
param withPreviousOriginSecret bool = false
```

After the `tags` variable, add:

```bicep
// Only production has Front Door, so only production has this secret. A
// reference to a vault entry that does not exist fails the whole deploy,
// which is why staging must not carry one.
var originSecrets = inviteSource == 'front-door' ? concat([
  {
    name: 'front-door-origin-secret'
    keyVaultUrl: '${vaultUri}secrets/front-door-origin-secret'
    identity: uamiId
  }
], withPreviousOriginSecret ? [
  {
    name: 'front-door-origin-secret-previous'
    keyVaultUrl: '${vaultUri}secrets/front-door-origin-secret-previous'
    identity: uamiId
  }
] : []) : []

var originEnv = inviteSource == 'front-door' ? concat([
  { name: 'FRONT_DOOR_ORIGIN_SECRET', secretRef: 'front-door-origin-secret' }
], withPreviousOriginSecret ? [
  { name: 'FRONT_DOOR_ORIGIN_SECRET_PREVIOUS', secretRef: 'front-door-origin-secret-previous' }
] : []) : []
```

Change `secrets: [ ... ]` to `secrets: concat([ ... ], originSecrets)`,
keeping the five existing entries inside the brackets.

Change `env: [ ... ]` to `env: concat([ ... ], originEnv)`. Inside the
brackets, replace the line

```bicep
            { name: 'FRONT_DOOR_ID', value: frontDoorId }
```

with

```bicep
            { name: 'INVITE_SOURCE', value: inviteSource }
```

- [ ] **Step 2: `deploy-web.sh`**

In the staging branch of the `if`, add `invite_source="ingress"`. In the
production branch, add `invite_source="front-door"`.

Delete this whole block:

```bash
# Front Door only exists in front of production, and only from Task 15 onward.
# Reading the value back rather than setting it here keeps a redeploy from
# quietly turning the guard off again.
fdid="$(az containerapp show -g "$GROUP" -n "ca-genius-web-$ENV" \
        --query "properties.template.containers[0].env[?name=='FRONT_DOOR_ID'].value | [0]" -o tsv 2>/dev/null || true)"
```

and put this in its place:

```bash
# Set to true only while the Front Door secret is being changed. The vault
# must then also hold front-door-origin-secret-previous.
with_previous="${WITH_PREVIOUS_ORIGIN_SECRET:-false}"
```

In the `az deployment group create` call, replace `frontDoorId="${fdid:-}"`
with `inviteSource="$invite_source" withPreviousOriginSecret="$with_previous"`.

- [ ] **Step 3: The header rule, in `frontdoor.bicep`**

After the `workspaceResourceId` parameter, add:

```bicep
@description('What Front Door writes into X-Origin-Secret. Comes from the key vault through frontdoor.bicepparam, so it is never on a command line.')
@secure()
param originSecret string
```

After the `origin` resource, add:

```bicep
// The app refuses the invite routes unless a request carries this header.
// Overwrite, not Append: a caller who sends a header of their own has it
// replaced. Note that Front Door keeps the value as plain text, so anyone
// who can read this profile in Azure can read it.
resource originRules 'Microsoft.Cdn/profiles/ruleSets@2023-05-01' = {
  parent: profile
  name: 'origin'
}

resource originSecretRule 'Microsoft.Cdn/profiles/ruleSets/rules@2023-05-01' = {
  parent: originRules
  name: 'OriginSecret'
  properties: {
    order: 1
    conditions: []
    actions: [
      {
        name: 'ModifyRequestHeader'
        parameters: {
          typeName: 'DeliveryRuleHeaderActionParameters'
          headerAction: 'Overwrite'
          headerName: 'X-Origin-Secret'
          value: originSecret
        }
      }
    ]
    matchProcessingBehavior: 'Continue'
  }
}
```

In the `route` resource, add this property next to `originGroup`:

```bicep
    ruleSets: [
      {
        id: originRules.id
      }
    ]
```

and change its `dependsOn` to `[ origin, originSecretRule ]`.

Also fix the comment on `rateLimitThreshold`. Add one sentence at its end:
"Front Door counts per server, so this is a rough shield. The app keeps the
exact count."

- [ ] **Step 4: `frontdoor.bicepparam`**

```bicep
using './frontdoor.bicep'

param originHost = readEnvironmentVariable('ORIGIN_HOST')
param workspaceResourceId = readEnvironmentVariable('WORKSPACE_ID')
param originSecret = az.getSecret(
  'db9ff67f-d735-4a59-803b-51516b5fb2a2',
  'rg-genius-prod',
  'kv-genius-prod-fikia',
  'front-door-origin-secret'
)
```

- [ ] **Step 5: `deploy-frontdoor.sh`**

Change the header comment's first three lines to:

```bash
# Puts Front Door in front of the production website, with the invite rate
# limit and the secret header the app checks for. Then waits until the invite
# routes answer through it. Safe to run again.
```

Replace the deployment call's two lines

```bash
  --template-file "$HERE/frontdoor.bicep" \
  --parameters originHost="$origin" workspaceResourceId="$workspace" \
```

with

```bash
  --parameters "$HERE/frontdoor.bicepparam" \
```

and put `export ORIGIN_HOST="$origin" WORKSPACE_ID="$workspace"` on its own
line just before `out="$(az deployment group create`.

Delete the `fdid=` line and this whole block:

```bash
# Switching the app's own guard on is what closes the container app's public
# address as a way around the rate limit.
az containerapp update -g "$GROUP" -n ca-genius-web-prod \
  --set-env-vars "FRONT_DOOR_ID=$fdid" --output none
```

At the end of the script, add:

```bash
# An empty body is turned away before the count, so this writes nothing and
# uses none of anyone's allowance. 404 means the app did not see the secret
# header yet. One try every 20 seconds stays under Front Door's own limit.
echo
echo "Waiting for the invite routes to answer through Front Door ..."
for i in $(seq 1 30); do
  code="$(curl -s -o /dev/null -w '%{http_code}' -X POST "https://$endpoint/api/invites/check" \
          -H 'Content-Type: application/json' -d '{}' || echo 000)"
  echo "  try $i: $code"
  if [ "$code" = "400" ]; then echo "Ready."; exit 0; fi
  sleep 20
done
echo "Not ready after ten minutes. The last answer was $code."
echo "404 means the app is not seeing the secret header. 503 means the app's own settings are wrong."
exit 1
```

- [ ] **Step 6: `put-secrets.sh`**

After the `put_from_pass cms-revalidate-secret` line, add:

```bash
# Front Door sits in front of production only.
if [ "$ENV" = "prod" ]; then
  put_from_pass front-door-origin-secret kelele/azure/front-door-origin-secret
fi
```

- [ ] **Step 7: `firestore.indexes.json`**

Replace `"fieldOverrides": []` with:

```json
  "fieldOverrides": [
    {
      "collectionGroup": "inviteAttempts",
      "fieldPath": "expiresAt",
      "ttl": true,
      "indexes": []
    }
  ]
```

- [ ] **Step 8: The live test script**

Create `scripts/check-invite-limit.sh` and make it executable (`chmod +x`):

```bash
#!/usr/bin/env bash
# Sends wrong invite codes to one site, each on its own connection, and
# counts the answers. It only reads: a wrong code changes no invite.
#
#   scripts/check-invite-limit.sh https://genius-staging.fikia.app 20
#   EXPECT_PASS=5 scripts/check-invite-limit.sh https://genius-staging.fikia.app 20
#   EXPECT_PASS=0 scripts/check-invite-limit.sh <site> 3 -H 'X-Forwarded-For: 203.0.113.9'
#
# Anything after the count is handed to curl.
set -euo pipefail

BASE="${1:-}"
COUNT="${2:-20}"
if [ "$#" -ge 2 ]; then shift 2; else shift "$#"; fi

case "$BASE" in
  https://genius-staging.fikia.app|https://genius-prod-a2bka5cecacyc2gs.z02.azurefd.net|http://localhost:3000) ;;
  *)
    echo "Usage: $0 <site> [count] [curl options]"
    echo "The site must be staging, production's Front Door address, or http://localhost:3000."
    exit 2 ;;
esac

body="$(mktemp)"
trap 'rm -f "$body"' EXIT

pass=0; app=0; edge=0; other=0
for i in $(seq 1 "$COUNT"); do
  code="$(curl -s -o "$body" -w '%{http_code}' -X POST "$BASE/api/invites/check" \
          -H 'Content-Type: application/json' -d '{"code":"ZZZZ-ZZZZ"}' "$@" || echo 000)"
  if [ "$code" = "400" ]; then
    pass=$((pass + 1)); what="let in"
  elif [ "$code" = "429" ] && grep -q "rate-limited" "$body"; then
    app=$((app + 1)); what="refused by the app"
  elif [ "$code" = "429" ]; then
    edge=$((edge + 1)); what="refused by Front Door"
  else
    other=$((other + 1)); what="unexpected: $(head -c 200 "$body")"
  fi
  echo "  $i: $code $what"
done

echo "let in: $pass, refused by the app: $app, refused by Front Door: $edge, unexpected: $other"

if [ "$other" -ne 0 ]; then echo "FAIL: unexpected answers."; exit 1; fi
if [ -n "${EXPECT_PASS:-}" ] && [ "$pass" -ne "$EXPECT_PASS" ]; then
  echo "FAIL: expected $EXPECT_PASS let in, saw $pass."
  exit 1
fi
echo "OK"
```

- [ ] **Step 9: Compile and check everything that can be checked here**

```bash
az bicep build --file deploy/azure/env/web.bicep --stdout > /dev/null && echo "web ok"
az bicep build --file deploy/azure/frontdoor.bicep --stdout > /dev/null && echo "frontdoor ok"
bash -n deploy/azure/deploy-web.sh && bash -n deploy/azure/deploy-frontdoor.sh \
  && bash -n deploy/azure/put-secrets.sh && bash -n scripts/check-invite-limit.sh && echo "scripts ok"
python3 -c 'import json; json.load(open("firestore.indexes.json")); json.load(open("firebase.json")); print("json ok")'
grep -rn "FRONT_DOOR_ID\|frontDoorId=" deploy src .github
scripts/check-invite-limit.sh https://example.com 1; echo "exit $?"
```

Expected: `web ok`, `frontdoor ok`, `scripts ok`, `json ok`. The grep prints
nothing. The last command prints the usage text and `exit 2`. The
`frontDoorId` output at the bottom of `frontdoor.bicep` may stay.

The `.bicepparam` file is not compiled here, because that reads the vault.
It is exercised in Task 8.

- [ ] **Step 10: The record**

In `AGENTS.md`, after the paragraph that begins "Creators join by invite.",
add:

```markdown
The two routes that try a code, `/api/invites/check` and
`/api/invites/redeem`, share one allowance of five tries in any 60 seconds
per address. The app counts it, in `inviteAttempts`, one document per
address inside a transaction (`src/lib/invites/attempts.ts`). Front Door has
a limit of its own, but each of its servers counts alone, so at five a
minute it leaks: eight requests passed it on 2026-09-30. Do not remove the
app's count on the grounds that Front Door has one.

`INVITE_SOURCE` says where the caller's address may be read from:
`front-door` on production, `ingress` on staging. There is no value that
means open, and a deployed server without it answers 503 on both routes.
The pipelines only swap the image, so the setting has to be on the
container app before code that needs it arrives. On production the proof
that a request came through Front Door is the `X-Origin-Secret` header,
never `X-Azure-FDID`: that id is public, and anyone calling the container
app's own address can send it.
```

In `docs/superpowers/specs/2026-09-25-azure-migration-design.md`, replace

```
Staging has no Front Door and no rate limit. Nobody but the team uses it.
```

with

```
Staging has no Front Door. Since 2026-10-02 it has the app's own count of
invite tries, the same as production. See
`2026-10-02-invite-attempt-limit-design.md`.
```

In `docs/superpowers/specs/2026-09-18-creator-invites-design.md`, add as the
first bullet under `## Rate limit`:

```
- **Superseded on Azure**: the limit is now counted by the app. See
  `2026-10-02-invite-attempt-limit-design.md`. The nginx notes below
  describe the Contabo server.
```

- [ ] **Step 11: Commit, only with the owner's go**

```bash
git add deploy/azure scripts/check-invite-limit.sh firestore.indexes.json AGENTS.md \
  docs/superpowers/specs docs/superpowers/plans/2026-10-02-invite-attempt-limit.md
git commit -m "Deploy the invite limit settings and the Front Door secret header"
```

---

### Task 7: Staging

Every step here changes something outside this machine. Get the owner's go
before the first one.

- [ ] **Step 1: Put the setting on the staging app first**

The pipeline only swaps the image. If the new code arrived without the
setting, both invite routes would answer 503. The value is not a secret.

```bash
az account show --query user.name -o tsv   # must print ewutung@fikia.ug
az containerapp update -g rg-genius-staging -n ca-genius-web-staging \
  --subscription db9ff67f-d735-4a59-803b-51516b5fb2a2 \
  --set-env-vars INVITE_SOURCE=ingress --output none
az containerapp show -g rg-genius-staging -n ca-genius-web-staging \
  --query "properties.template.containers[0].env[?name=='INVITE_SOURCE'].value | [0]" -o tsv
```

Expected: the last command prints `ingress`.

- [ ] **Step 2: Push, with the owner's go, and wait for the pipeline**

```bash
git push origin develop
gh run watch "$(gh run list --branch develop --limit 1 --json databaseId -q '.[0].databaseId')" --exit-status
```

Expected: the run succeeds.

- [ ] **Step 3: Deploy the cleanup rule to staging**

```bash
npx firebase-tools deploy --only firestore:indexes --project staging
```

Expected: success. If the permission check refuses it, stop and ask the
owner to run it. Do not find another way to run it.

- [ ] **Step 4: Abuse test**

Staging sleeps when idle, so wake it first.

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://genius-staging.fikia.app/api/health
EXPECT_PASS=5 scripts/check-invite-limit.sh https://genius-staging.fikia.app 20
```

Expected: health `200`. Then tries 1 to 5 "let in", tries 6 to 20 "refused
by the app", and `OK`.

- [ ] **Step 5: A forged address buys nothing**

Run straight after Step 4, inside the same minute:

```bash
EXPECT_PASS=0 scripts/check-invite-limit.sh https://genius-staging.fikia.app 3 \
  -H 'X-Forwarded-For: 203.0.113.9'
```

Expected: three "refused by the app" and `OK`. If any is let in, Container
Apps is not adding the caller at the end of the header. Stop, report, and do
not go on to production.

- [ ] **Step 6: The allowance comes back**

Wait 65 seconds after Step 5, then:

```bash
EXPECT_PASS=1 scripts/check-invite-limit.sh https://genius-staging.fikia.app 1
```

Expected: one "let in" and `OK`.

- [ ] **Step 7: Normal use, in a real browser**

Wait another 65 seconds so the allowance is full. Make one staging invite:

```bash
node --env-file=.env.local .superpowers/sdd/2026-09-18-creator-invites/browser-invite.mjs
```

It prints a code. In a browser window with no sign-in, open
`https://genius-staging.fikia.app/apply`. On the join screen, with a new
test email address:

1. Enter a wrong code and submit.
2. Enter a second wrong code and submit.
3. Enter the printed code and submit.
4. Carry on until the first step of the application wizard shows.

Expected: no "too many tries" message at any point, and the wizard opens.

Then count what the app saw:

```bash
az containerapp logs show -g rg-genius-staging -n ca-genius-web-staging \
  --type console --tail 300 --format text | grep "\[invites\] attempt" | tail -20
```

Expected: exactly four new lines for one key, all `admitted`, the last
`n=4`. Write the real number into the report. If it is higher than four,
the client makes a call this plan did not count. Stop and report it,
because the margin under five is then gone.

Delete the test account and its records afterwards, the way
`.superpowers/sdd/2026-09-18-creator-invites/e2e-invites.mjs` cleans up, or
ask the owner to remove it in the Firebase console.

- [ ] **Step 8: Write down what was and was not tested**

Add a section "Invite attempt limit, 2026-10-02" to
`docs/superpowers/reports/2026-09-25-azure-staging-test.md` with the real
output of Steps 4 to 7 and one line each for anything skipped.

---

### Task 8: Production

Production on Azure has no public traffic yet. `genius.kelelecollective.org`
still points at the old server. Nothing here changes that.

**Stop before Step 1 and ask the owner in plain words: "May I create the new
Front Door secret, put it in the production key vault, and deploy Front Door
and the production app?" Do not go on without a clear yes.**

- [ ] **Step 1: Make the secret**

The value goes straight into the store. Nothing prints it.

```bash
pass generate --no-symbols kelele/azure/front-door-origin-secret 48 > /dev/null
pass show kelele/azure/front-door-origin-secret | tr -d '\n' | wc -c
pass git push
```

Expected: `48`.

- [ ] **Step 2: Put it in the vault, and nothing else**

`put-secrets.sh` would rewrite every production secret. This writes one.

```bash
f="$(mktemp -p /dev/shm)"
( umask 077; printf '%s' "$(pass show kelele/azure/front-door-origin-secret)" > "$f" )
az keyvault secret set --vault-name kv-genius-prod-fikia --name front-door-origin-secret \
  --file "$f" --output none
rm -f "$f"
az keyvault secret show --vault-name kv-genius-prod-fikia --name front-door-origin-secret \
  --query "attributes.enabled" -o tsv
```

Expected: `true`.

- [ ] **Step 3: Deploy the app, keeping its two test-time settings**

Production currently runs with a site address and an invite allowlist that
are set for testing. Read them back and pass them in, so this deploy changes
only what this plan is about.

```bash
q="properties.template.containers[0].env"
site="$(az containerapp show -g rg-genius-prod -n ca-genius-web-prod --query "$q[?name=='SITE_URL'].value | [0]" -o tsv)"
allow="$(az containerapp show -g rg-genius-prod -n ca-genius-web-prod --query "$q[?name=='INVITE_EMAIL_ALLOWLIST'].value | [0]" -o tsv)"
echo "site=$site allowlist-length=${#allow}"
SITE_URL_OVERRIDE="$site" ALLOWLIST_OVERRIDE="$allow" deploy/azure/deploy-web.sh prod
```

Expected: the script prints the app's address. If `site` or `allow` came
back empty, stop and report: do not deploy with the defaults.

Then confirm the settings, without printing the secret:

```bash
az containerapp show -g rg-genius-prod -n ca-genius-web-prod \
  --query "properties.template.containers[0].env[?name=='INVITE_SOURCE' || name=='FRONT_DOOR_ORIGIN_SECRET'].{name:name,value:value,secretRef:secretRef}" -o table
```

Expected: `INVITE_SOURCE` with value `front-door`, and
`FRONT_DOOR_ORIGIN_SECRET` with a `secretRef` and no value.

- [ ] **Step 4: Deploy Front Door**

```bash
deploy/azure/deploy-frontdoor.sh
```

Expected: it ends with `Ready.` If it ends with "Not ready", read the last
status code against the two hints it prints, and stop.

- [ ] **Step 5: The container app's own address is closed to the invite routes**

`decoy-not-the-secret` is a made-up value. Never use the real one in a test.

```bash
origin="https://ca-genius-web-prod.purplesky-91da5e5b.southafricanorth.azurecontainerapps.io"
fdid="$(az afd profile show -g rg-genius-prod --profile-name afd-genius-prod --query frontDoorId -o tsv)"
try() {
  curl -s -o /dev/null -w "%{http_code} " -X POST "$origin/api/invites/check" \
    -H 'Content-Type: application/json' -d '{"code":"ZZZZ-ZZZZ"}' "$@"
}
try
try -H "X-Azure-FDID: $fdid"
try -H "X-Origin-Secret: decoy-not-the-secret"
echo
curl -s -o /dev/null -w "%{http_code}\n" "$origin/api/health"
```

Expected: `404 404 404`, then `200`. The second 404 is the defect this work
closes: the real Front Door id no longer opens the route.

- [ ] **Step 6: Front Door overwrites a forged secret**

```bash
fd="https://genius-prod-a2bka5cecacyc2gs.z02.azurefd.net"
curl -s -o /dev/null -w "%{http_code}\n" -X POST "$fd/api/invites/check" \
  -H 'Content-Type: application/json' -H 'X-Origin-Secret: decoy-not-the-secret' -d '{}'
```

Expected: `400`. A `404` would mean Front Door passed the caller's header on
unchanged. Stop and report.

- [ ] **Step 7: Exactly five, through Front Door**

Wait 65 seconds, then:

```bash
EXPECT_PASS=5 scripts/check-invite-limit.sh https://genius-prod-a2bka5cecacyc2gs.z02.azurefd.net 8
```

Expected: five "let in", three refused by the app or by Front Door, and
`OK`. On 2026-09-30 all eight were let in.

- [ ] **Step 8: A forged address buys nothing**

Straight after Step 7:

```bash
EXPECT_PASS=0 scripts/check-invite-limit.sh https://genius-prod-a2bka5cecacyc2gs.z02.azurefd.net 2 \
  -H 'X-Azure-SocketIP: 203.0.113.9'
```

Expected: two refused and `OK`. If one is let in, Front Door does not
overwrite that header and the address cannot be trusted. Stop. The spec says
the address source is then chosen again before anything ships.

- [ ] **Step 9: Health and the pages are untouched**

```bash
for p in /api/health / /about /blog /terms /privacy /login; do
  curl -s -o /dev/null -w "$p %{http_code}\n" "https://genius-prod-a2bka5cecacyc2gs.z02.azurefd.net$p"
done
```

Expected: `200` for all seven.

- [ ] **Step 10: Clean up, and deploy the cleanup rule**

The test left one count document in the production database. Production has
no public traffic yet, so every document in `inviteAttempts` came from these
tests. List them and delete them, with the owner's go. If the permission
check refuses, ask the owner to delete the collection in the Firebase
console.

Ask the owner to run, or to allow:

```bash
npx firebase-tools deploy --only firestore:indexes --project prod
```

This deploys indexes only. It does not deploy `firestore.rules`, which has
its own order in the cutover plan.

- [ ] **Step 11: Write down what was and was not tested**

Add a section "Invite attempt limit, 2026-10-02" to
`docs/superpowers/reports/2026-09-25-azure-production-test.md` with the real
output of Steps 5 to 9. In the same edit, correct the three old claims in
that report: that the rate limit needs domain validation, that "every row
was compared" "byte for byte", and "six scripts". State plainly that no
signed-in invite journey was run on production and that the custom address
was not tested.

- [ ] **Step 12: Update the saved notes**

In the memory file `azure-migration-state.md`, change "Not built as of
2026-10-02" to what is now true, and add the one-secret command from Step 2
as the way to change the secret later, together with
`WITH_PREVIOUS_ORIGIN_SECRET=true`.
