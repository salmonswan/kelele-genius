# Open Gallery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Visitors reach the gallery straight from the landing card, and sign-in comes as a popup after 30 seconds or when they press a members-only control.

**Architecture:** `/` stops being gated by `AuthGate`. A new `HomeGate` shows the landing card or the gallery from a per-visit memory in `sessionStorage`. One `SignInPopup`, mounted once in `Providers`, is opened through a small zustand store by the timer, the contact card, the save button and the top bar. Guest mode is removed.

**Tech Stack:** Next 16 (app router), React, zustand, `@base-ui/react` dialog (`src/components/ui/dialog.tsx`), Firebase Auth, vitest (node environment, pure logic only), Playwright walks in `.superpowers/sdd/2026-09-18-creator-invites/`.

**Spec:** `docs/superpowers/specs/2026-11-27-open-gallery-design.md`

## Global Constraints

- Read the relevant guide in `node_modules/next/dist/docs/` before changing Next code.
- Keep `AuthGate` skipping `/profile`. `/dashboard` and `/admin` stay locked in `src/proxy.ts` and `AuthGate`, with the signed-out marker as today.
- No change to Firestore or Storage rules, `/apply`, invites, `/confirm` or `/reset`.
- The popup offers what the sign-in form offers today: email and password, sign up with the terms tick, "Forgot password". Nothing new.
- Visible copy: "Not now" on the timed popup's close button. Keep the existing intro "Sign in to see all details of creators and save your favourites."
- Timer: 30 seconds (`30_000` ms) after the visitor first reaches the gallery in a visit.
- A visit is `sessionStorage`. Keys: `genius.explored`, `genius.galleryReachedAt`, `genius.timedPromptDone`, `genius.staleCookieCleared`.
- No em or en dashes anywhere, in code, comments, copy or commits. Plain language.
- Commit messages: No Claude/AI/LLM references in commit messages, and no attribution trailers.
- Never more than 6 test workers. Pre-deploy check is `npm run build`, not a stand-in.
- Local server on port 3999 against the `kelele-genius-staging` Firebase project. Never repoint it.

## Review Focus

1. A signed-in person whose Firestore profile loads slowly must never see the landing card flash. Decide "signed in" from `firebaseUser`, not `appUser`. Pinned in Task 4 Step 2 and Task 5 walk step "signed-in reload".
2. The popup opened from the profile window must sit above it. Escape closes only the popup, and the profile window stays open. Pinned in the Task 5 walk.
3. Any popup the visitor already saw before 30 seconds (from contact details or save) counts as the timed one, so they do not get a second popup right after closing the first. Pinned in Task 1 `timedPromptDelay` tests.
4. A wrong password in the popup shows the error inside the popup, and the popup stays open. Pinned in the Task 5 walk.
5. A forged stale cookie on `/` must not trap the person: after visiting `/`, `/login` renders the form instead of bouncing. Pinned in Task 5 (stale-cookie walk).

---

### Task 1: Visit memory, timer rule and popup store

**Files:**
- Create: `src/lib/visit.ts`, `src/lib/visit.test.ts`
- Create: `src/lib/auth/timed-prompt.ts`, `src/lib/auth/timed-prompt.test.ts`
- Create: `src/stores/sign-in-prompt.ts`

**Interfaces:**
- Produces, in `src/lib/visit.ts` (every function takes an optional `store: Pick<Storage, "getItem" | "setItem">`, default `window.sessionStorage`, and returns a safe default if storage throws, as private browsing can):
  - `hasExplored(store?): boolean`, `markExplored(store?): void` (key `genius.explored`)
  - `galleryReachedAt(store?): number | null`, `markGalleryReached(now: number, store?): void`. This writes only if the key is not set yet (key `genius.galleryReachedAt`).
  - `isTimedPromptDone(store?): boolean`, `markTimedPromptDone(store?): void` (key `genius.timedPromptDone`)
  - `isStaleCookieCleared(store?): boolean`, `markStaleCookieCleared(store?): void` (key `genius.staleCookieCleared`)
- Produces, in `src/lib/auth/timed-prompt.ts`:
  - `export const TIMED_PROMPT_MS = 30_000`
  - `timedPromptDelay(s: { now: number; reachedAt: number | null; done: boolean; signedIn: boolean; authLoading: boolean; popupOpen: boolean; pathname: string }): number | null`. This returns how many ms to wait before opening, or `null` for "do not schedule". It returns `null` when `authLoading`, `signedIn`, `done`, `popupOpen`, `reachedAt === null`, or the path is not `/` and does not start with `/profile/`. Otherwise it returns `Math.max(0, reachedAt + TIMED_PROMPT_MS - now)`.
- Produces, in `src/stores/sign-in-prompt.ts`:
  - `type SignInReason = "timer" | "contact" | "save" | "nav"`
  - `useSignInPrompt` zustand store: `{ open: boolean; reason: SignInReason | null; show(reason: SignInReason): void; close(): void }`. `show` also calls `markTimedPromptDone()` (Review Focus 3). `close` sets `open: false, reason: null`.

- [ ] **Step 1: Write the failing tests.** `visit.test.ts` uses a `Map`-backed fake store. Test cases:
  - Each `has`/`is` returns `false` on an empty store and `true` after its `mark`.
  - `markGalleryReached(1000)` then `markGalleryReached(5000)` leaves `galleryReachedAt()` at `1000`.
  - A store whose `getItem` throws makes `hasExplored` return `false` without throwing.

  `timed-prompt.test.ts` cases, with base `{ now: 1000, reachedAt: 1000, done: false, signedIn: false, authLoading: false, popupOpen: false, pathname: "/" }`:
  - base gives `30000`
  - `now: 21000` gives `10000`
  - `now: 99000` gives `0`
  - `pathname: "/profile/abc"` gives `30000`
  - each of `signedIn`, `done`, `popupOpen` and `authLoading` set to `true` gives `null`
  - `reachedAt: null` gives `null`
  - each of `pathname` `"/login"`, `"/dashboard"` and `"/profile"` gives `null`
- [ ] **Step 2:** Run `npx vitest run src/lib/visit.test.ts src/lib/auth/timed-prompt.test.ts`. Expected: FAIL, because the modules are missing.
- [ ] **Step 3:** Implement the two modules and the store as the Interfaces block says.
- [ ] **Step 4:** Run the same command again. Expected: PASS.
- [ ] **Step 5:** Commit: `git commit -m "Add the visit memory, the timed sign-in rule and the sign-in popup store"`

### Task 2: Remove guest mode

**Files:**
- Modify: `src/stores/auth.ts`: drop `isGuest`, `setGuest`. `useCurrentUser` returns `appUser`.
- Modify: `src/types/user.ts`: drop `isGuest` and `guestUser`.
- Modify: `src/components/auth/finder-auth-card.tsx`: drop `handleGuest` and the "Continue as Guest" button.
- Modify: `src/components/app-shell/top-nav.tsx`: drop the guest branches and the "Guest" or "Exit guest mode" labels. On sign out, call `markExplored()` from Task 1, then `router.replace("/")`.
- Modify, dropping `isGuest` checks only: `src/app/(app)/dashboard/page.tsx`, `src/components/profile/owner-actions.tsx`, `src/components/apply/wizard.tsx` (lines 97, 145, 336 and the comment at 401), `src/lib/auth/create-account.ts` (the `setGuest(false)` line and its comment), `src/hooks/use-bookmarks.ts`, `src/components/profile/link-up-card.tsx`.

**Interfaces:**
- Consumes: `markExplored` (Task 1).
- Produces: `AppUser` with no `isGuest`. "Visitor" now means `useCurrentUser() === null`.

- [ ] **Step 1:** Make the edits.
- [ ] **Step 2:** Run `grep -rn "isGuest\|guestUser\|setGuest\|Continue as Guest\|guest mode" src`. Expected: no output.
- [ ] **Step 3:** Run `npm run build` and `npm test`. Expected: both clean.
- [ ] **Step 4:** Commit: `git commit -m "Remove guest mode, a visitor is now simply someone not signed in"`

### Task 3: The sign-in popup and the controls that open it

**Files:**
- Modify: `src/components/auth/finder-auth-card.tsx`
- Create: `src/components/auth/sign-in-popup.tsx`
- Create: `src/components/auth/timed-sign-in-prompt.tsx`
- Modify: `src/components/providers.tsx`
- Modify: `src/components/profile/link-up-card.tsx`, `src/hooks/use-bookmarks.ts`, `src/components/app-shell/top-nav.tsx`

**Interfaces:**
- Consumes: `useSignInPrompt`, `timedPromptDelay`, `galleryReachedAt`, `isTimedPromptDone` (Task 1).
- Produces:
  - `FinderAuthCard` gains optional `onDone?: () => void`, and `onBack` becomes optional. When `onDone` is given, a successful sign-in or sign-up awaits `startSession` (sign-in) or `createFinderAccount` (sign-up) exactly as today, then calls `onDone()` instead of `router.replace(next)` and `router.refresh()`. With no `onBack`, the back button is not rendered.
  - `SignInPopup()`, with no props. It reads `useSignInPrompt`, renders `FinderAuthCard` in a dialog, and keeps its own `mode` state for switching between login and signup. It also has a "Not now" button that calls `close()`. It closes itself when `useCurrentUser()` becomes non-null.
  - `TimedSignInPrompt()`, with no props. It renders nothing. It recomputes `timedPromptDelay` on every change of `pathname`, auth state and popup state, uses `setTimeout` (cleared on change), and calls `show("timer")` when the timer fires.

- [ ] **Step 1:** Add `onDone` and the optional `onBack` to `FinderAuthCard`.
- [ ] **Step 2:** Build `SignInPopup` on `src/components/ui/dialog.tsx`. It must stack above `ProfileModal` (`fixed inset-0 z-50`). Use a higher z-index on the popup and its backdrop, and check this in Task 5. Escape and the backdrop close the popup. `close()` is the only thing they do.
- [ ] **Step 3:** Build `TimedSignInPrompt`. Use `firebaseUser` from `useAuthStore` for `signedIn`, so a slow profile load does not count as signed out.
- [ ] **Step 4:** Mount both inside `Providers`, after `{children}`.
- [ ] **Step 5:** Wire the controls:
  - `LinkUpCard`: the signed-out `<Link href="/login?next=...">` becomes a `<button>` calling `show("contact")`. Keep its label and icon.
  - `useBookmarks().toggle`: with no user, call `useSignInPrompt.getState().show("save")` in place of the toast.
  - `TopNav`: the "Sign in" `<Link href="/login">` becomes a button calling `show("nav")`.
- [ ] **Step 6:** Run `npm test` and `npm run build`. Expected: both pass.
- [ ] **Step 7:** Commit: `git commit -m "Open a sign-in popup from contact details, saving, the top bar and after 30 seconds"`

### Task 4: Open the homepage and move the landing card onto it

**Files:**
- Modify: `src/components/auth/auth-gate.tsx`: export `isPublicPath(pathname: string): boolean`, and make `/` (exactly) public.
- Create: `src/components/auth/auth-gate.test.ts`
- Create: `src/components/home/home-gate.tsx`
- Create: `src/components/auth/landing-backdrop.tsx`: the `BackgroundCards` plus gradient block, moved out of `auth-screen.tsx`.
- Modify: `src/app/(app)/page.tsx`: render `<HomeGate />`.
- Modify: `src/components/auth/auth-screen.tsx`, `src/app/login/page.tsx`

**Interfaces:**
- Consumes: `hasExplored`, `markExplored`, `markGalleryReached`, `isStaleCookieCleared`, `markStaleCookieCleared` (Task 1).
- Produces:
  - `isPublicPath`: `"/"` gives `true`, `"/profile/x"` gives `true`, `"/profile"` gives `true`, `"/dashboard"` gives `false`, `"/admin"` gives `false`, and `"/profiles"` gives `false`.
  - `HomeGate()`, with no props. It shows:
    - a spinner until mounted and `useAuthStore` `loading` is false
    - the gallery (`<Directory />`) if `firebaseUser` is set or `hasExplored()` is true
    - otherwise `LandingCard` over `LandingBackdrop` as a `fixed inset-0` layer above the top bar (`z-40`).
  - `LandingCard`'s Explore button calls `markExplored()` and swaps in the gallery. Its "this way!" link goes to `/login?view=creator`.
  - Whenever the gallery renders for a visitor, `HomeGate` calls `markGalleryReached(Date.now())`.
  - The stale cookie fix lives in `HomeGate`. It runs once, when `loading` is false, `firebaseUser` is null and `!isStaleCookieCleared()`. It calls `markStaleCookieCleared()`, then `fetch("/api/auth/logout", { method: "POST" })`. A failed request is logged with `console.error("[auth] could not clear a stale session cookie", err)` and shows nothing to the visitor.
  - `/login`:
    - `view=creator` opens `AuthScreen` with `initialView="creator"`.
    - With no `view`, it opens `initialView="finder"` whatever `next` is.
    - The landing view's Explore inside `AuthScreen` calls `markExplored()`, then `router.push("/")`.

- [ ] **Step 1:** Write `auth-gate.test.ts` with the six `isPublicPath` cases above. Run `npx vitest run src/components/auth/auth-gate.test.ts`. Expected: FAIL, because `isPublicPath` is not exported yet.
- [ ] **Step 2:** Make `isPublicPath` pass. Then build `HomeGate`, `LandingBackdrop`, and the `auth-screen.tsx` and `login/page.tsx` changes. The landing or gallery decision reads `sessionStorage` only after mount, so the server render and the first client render are both the spinner (Review Focus 1).
- [ ] **Step 3:** Run `npm test` and `npm run build`. Expected: both pass.
- [ ] **Step 4:** Commit: `git commit -m "Show the landing card and the gallery on the homepage without a sign-in step"`

### Task 5: Prove it in a real browser

**Files:**
- Modify: `.superpowers/sdd/2026-09-18-creator-invites/stale-cookie-check.mjs`. With a forged cookie, `/` now settles on the visitor view (the landing card text "Explore Ugandan Talent"), not on `/login`. Add a step that then opens `/login` and expects the sign-in form to render at `/login`. The `/dashboard` and `/login?signedout=1` checks are unchanged.
- Create: `.superpowers/sdd/2026-09-18-creator-invites/open-gallery-walk.mjs`. Follow `contact-check.mjs` for making a throwaway finder account on staging with the Admin SDK, and delete that account at the end, even on failure.

Run every walk with `node --env-file=.env.local <script>` against `BASE=http://localhost:3999`, with Chrome at `/usr/bin/google-chrome`. After `domcontentloaded`, wait for `load` plus 3 seconds before clicking.

- [ ] **Step 1:** Write the walk. Each line is one assertion:
  1. A new context on `/` shows "Explore Ugandan Talent". Click it and the gallery shows, at URL `/`.
  2. Reload, and the gallery shows, not the landing card. A new context shows the landing card again.
  3. Open a profile from the gallery (the profile window). Press "Sign in to see contact details". The popup is visible above the profile window. Press Escape, and the popup is gone while the profile window is still open (Review Focus 2).
  4. Press it again. Enter a wrong password, and the error text shows inside the popup, which stays open (Review Focus 4).
  5. Sign in with the throwaway account. The popup closes, the URL is unchanged, and the contact card shows details or "no contact details" text, not the sign-in button.
  6. Signed-in reload of `/`: sample the page every 100 ms for 3 s. "Explore Ugandan Talent" is never visible (Review Focus 1).
  7. In a new visitor context, explore and do nothing for 31 s. The popup with "Not now" is visible. Press "Not now", wait 40 s, and no popup shows.
  8. In the same context, press a save button on a gallery card, and the popup shows again.
  9. In a new visitor context, explore, press save at 5 s, then close the popup. Wait until 40 s, and no popup shows (Review Focus 3).
  10. A signed-in member presses contact details and gets details with no popup. This is the normal use of the refusal.
  11. `/dashboard` with no sign-in ends at `/login`.
  12. Save screenshots of the landing card, the gallery and the popup at widths 390 and 1280, into `.superpowers/sdd/2026-09-18-creator-invites/open-gallery/`.
- [ ] **Step 2:** Start the local server on 3999 and run both walks. Expected: every assertion passes. Read the screenshots yourself.
- [ ] **Step 3:** Run `npm test` and `npm run build` once more. Expected: both pass.
- [ ] **Step 4:** Update the "Signing in" section of `AGENTS.md`. `/` is public now. `HomeGate` clears a stale cookie once per visit, and `AuthGate` still sends `/dashboard` and `/admin` to `/login?signedout=1`. Guest mode is gone.
- [ ] **Step 5:** Commit: `git commit -m "Walk the open gallery and the sign-in popup end to end, and note the change in AGENTS.md"`
