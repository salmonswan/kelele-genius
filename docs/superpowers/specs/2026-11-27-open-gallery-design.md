# Open gallery, sign in by popup

Date: 2026-11-27. Status: agreed in conversation, waiting for review.

## Why

Today every visitor has to get past a sign-in form before they see any
talent. The owner wants people to see the work first, because that is what
makes them want an account. Sign-in should come to the visitor when they
need it, not stand in front of the gallery.

## What the visitor sees

1. A visitor with no account opens the homepage (`/`). They see the landing
   card (logo, "The Best Multimedia Talent for Every Project.", "Explore
   Ugandan Talent", "Creators onboarding: this way!"), on the same background
   as today.
2. "Explore Ugandan Talent" swaps the landing card for the real gallery, on
   the same address. There is no sign-in form in between.
3. They can filter the gallery and open any public profile, in the window
   and on its own page, as a signed-in person can today.
4. Pressing a members-only control brings up a sign-in popup over the page.
   The members-only controls are "Sign in to see contact details" on the
   contact card and the save (bookmark) button, on gallery cards and on
   profiles. Every press opens it, every time.
5. Thirty seconds after the visitor first reaches the gallery in a visit,
   the same popup opens by itself. It has a "Not now" button. "Not now", or
   closing it any other way, means the timed popup does not come back in
   that visit. The popup from a members-only control is not affected.
6. Signing in or creating an account in the popup closes it and leaves the
   visitor where they were. The contact details then load in place, and a
   save that brought up the popup is not done for them (they press it
   again). Builder may choose to finish the save; say so if you do.
7. "Creators onboarding: this way!" shows the creator card, as it does today.

A visit lasts until the browser tab is closed (`sessionStorage`). A new
visit shows the landing card again. Within a visit, a reload or a return to
`/` goes straight to the gallery.

Signed-in people never see the landing card or the timed popup. They land
on the gallery as today.

## Goals

- No sign-in step between the landing card and the gallery.
- One sign-in popup, reused by the timer and by every members-only control.
- The sign-in guard keeps the fix for the old endless spinner (see "Signing
  in" in AGENTS.md).

## Non-goals

- No change to what the database lets a visitor read. Visitors can already
  read the gallery and public profiles. Contact details stay members-only in
  the rules and in `LinkUpCard`.
- No change to creator onboarding, `/apply`, invites, `/confirm` or
  `/reset`.
- No Google or other new way to sign in. The popup offers what the sign-in
  form offers today: email and password, sign up with the terms tick, and
  "Forgot password".

## Anti-goals (a failure even if it works)

- A popup that keeps coming back after "Not now".
- A visitor who sees a members-only control that silently does nothing.
- Any return of the endless spinner or of a bounce between `/` and `/login`.
- A first paint of the gallery followed by a jump to the landing card, or
  the reverse, for a person who should see the other one.

## Constraints

- Next 16. Read `node_modules/next/dist/docs/` before changing Next code.
- Keep `AuthGate` skipping `/profile` (see AGENTS.md "Creator data": the
  404 status depends on it).
- `/dashboard` and `/admin` stay locked, in `src/proxy.ts` and in
  `AuthGate`, with the signed-out marker as today.
- Plain language in every visible string, and no em or en dashes anywhere.

## Approaches considered

**A. The homepage stops requiring sign-in (chosen).** `/` renders for
anyone. A visitor who has not passed the landing card in this visit sees it
there. The sign-in popup is built from the existing sign-in form. The
front door becomes the real homepage and loads without a redirect to a
login address. (The page is drawn in the browser, as the gallery is today,
so this does not by itself change what search engines see.) The cost is a change to the sign-in guard,
which holds the spinner fix, so that fix gets tested again.

**B. Keep the pages, make guest mode stick.** The landing stays on
`/login`, "Explore" turns on guest mode and remembers it for the visit.
Smaller change, but every new visitor still goes through a spinner and a
redirect to a login address, and "guest" stays a pretend account with
special cases across the code. Not chosen: it hides the sign-in step rather
than removing it.

## Decided parts of the how

- `AuthGate` treats `/` (exactly) as public, as it treats `/profile` today.
  The proxy already lets `/` through.
- Guest mode goes away: `isGuest`, `setGuest`, `guestUser`, "Continue as
  Guest" and "Exit guest mode". A visitor is simply "no user", which every
  members-only control already handles. Remembering "explored this visit"
  replaces it.
- The landing card at `/` reuses `LandingCard`. Its "this way!" link goes
  to `/login` with the creator card open (a new `view=creator` value), so
  `/` does not have to fetch the contact email from the CMS. (Call made
  after review.)
- `/login` stays as its own page for direct links, invite links, password
  reset, the dashboard redirect and the signed-out marker. With no `next`
  it opens the sign-in form directly. Its back button still shows the
  landing card, and "Explore" there marks the visit as explored and goes to
  `/`. (Call made after review.)
- The top bar's "Sign in" and the contact card's "Sign in to see contact
  details" become buttons that open the popup, on the gallery, in the
  profile window and on the standalone `/profile/{id}` page. The save
  button opens it instead of the "Sign in to bookmark" toast. The popup is
  mounted once, high enough to sit above the profile window, and works on
  `/profile` even though that route is outside `AuthGate`. (Call made after
  review.)
- Guest mode is removed in full: the store, the `AppUser` type, the top
  bar, `dashboard/page.tsx`, `owner-actions.tsx`, `apply/wizard.tsx` and
  `create-account.ts`. (Call made after review.)
- Signing out returns to `/` (the gallery for that visit) rather than to
  `/login`.

## Left to the builder

- Where the popup's open or closed state lives (a small store is the
  obvious fit, next to `src/stores/auth.ts`).
- How `FinderAuthCard` serves both the page and the popup. On the page it
  goes to `next` after sign-in as today; in the popup it closes instead.
- What `/` shows while the browser has not yet said whether someone is
  signed in or has explored this visit. It must not flash the wrong screen
  (see anti-goals). A spinner for everyone, as today, is fine: today every
  visitor already waits behind `AuthGate`'s spinner.

## Stale session cookie (call made after review)

Before, `AuthGate` sent a person with a stale cookie (cookie set, Firebase
signed out) to `/login?signedout=1`, which dropped the cookie. Now `/`
renders for them as a visitor. Left in place, the cookie makes the proxy
send them from `/login` back to `/` every time, so they could only sign in
through the popup. The cookie is httpOnly, so browser code cannot see it.

So: once per visit, when Firebase has finished loading and says no one is
signed in, `/` posts to `/api/auth/logout`. That route only deletes the
cookie, so for a real visitor it does nothing. It must not run while
Firebase is still loading, and it must not run after the person signs in
through the popup in the same visit (the popup's sign-in sets a fresh
cookie). The stale-cookie walk proves it: forged cookie, open `/`, then
`/login` renders the form instead of bouncing.

## Testing

- Unit tests for the visit memory and the timer rule: fires once at 30
  seconds after first reaching the gallery, never after "Not now", never for
  a signed-in person, not while the popup is already open.
- Update `src/proxy.test.ts` and
  `.superpowers/sdd/2026-09-18-creator-invites/stale-cookie-check.mjs`. The
  stale-cookie walk on `/` now expects the visitor view, not a redirect.
  `/dashboard` and `/login` keep their current expectations.
- A browser walk against the local server (port 3999, staging Firebase):
  landing card, Explore, gallery, open a profile, press contact details,
  popup, sign in with a seeded test account, contact details appear in
  place; reload stays on the gallery; a new tab shows the landing card; wait
  30 seconds, popup, "Not now", wait another 40 seconds, no popup; press
  save, popup appears again.
- The refusal and its normal use, both: a visitor pressing contact details
  gets the popup, and a signed-in member pressing it gets the details with
  no popup.
- Screenshots of the landing card, the gallery and the popup on a phone
  width and a desktop width.
