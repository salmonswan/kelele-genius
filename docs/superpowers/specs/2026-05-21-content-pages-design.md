# Content Pages (About, Terms, Privacy) Design Spec

**Date:** 2026-05-21
**Scope:** Next.js app at `kelele.zen314.com` (`kelele_web_next`)
**Source of copy:** Genius concept document (Google Doc 1mSvQFqgOgCMuey6JX6No1fzLxGh-XzMA0wTB-OlpbcE)

## Goal

Replace the `/about` "Coming soon" stub with a real About page, and add Terms & Conditions and Privacy Policy pages. All copy comes from the concept doc. This is Group A of the concept-doc sync, minus the footer (deferred by user request).

## Non-Goals

- No footer component (deferred).
- No Blog work (separate Phase 2 effort).
- No "Verification Standards" page (referenced by the FAQ but does not exist; that link is dropped).
- No real team photos or company logos (using placeholder avatars).
- No new global styling tokens; reuse existing `kelele-*` Tailwind tokens.

## Pages

### About page

File: `src/app/(public)/about/page.tsx` (rewrite of the current stub).

Server component. Centered single column, `max-w-[720px] px-6 py-16`. Three blocks top to bottom:

**1. Intro**
- Headline (`font-heading`, bold): "The Genius Platform for Discovering Verified Creatives in Uganda with Ease."
- Paragraph (verbatim from doc, with the typo "We provides" corrected to "We provide"): "We provide independently verified profiles of amazing Ugandan multimedia creators. Kelele Collective acts as a trusted intermediary, opening up our network to recommend the right creators for the job at hand. Proudly Ugandan."
- The doc's "You're looking for a so and so... Blablabla. You have found" fragment is omitted (placeholder text).

**2. FAQ**
- Section heading: "Frequently asked questions".
- A `FaqAccordion` client component rendering five Q&A items verbatim from the doc:
  1. "Why does Uganda need a dedicated creators platform?"
  2. "Is Genius a free service?" (answer is the doc's "Why is Genius free?" paragraph)
  3. "How do you verify creators?"
  4. "How do I get a Genius profile?"
  5. "Is it hard to get verified?"
- In Q4's answer, the doc's "[Apply as a Creative]" reference becomes a Next.js `<Link href="/apply">` styled in `text-kelele-pink`.
- In Q3's answer, the doc's "Full criteria -> [Verification Standards]" line is omitted entirely (no target page exists).
- Default state: all items collapsed.

**3. Team**
- Section heading: "Who is behind Genius?".
- Two cards side by side (stack on mobile): Tobi and Toliva.
- Each card: an initials-circle placeholder avatar (reuse the visual treatment from creator cards: `rounded-full bg-kelele-pink text-white`), the name, and a one-line role descriptor.
  - Tobi: name "Tobi Fluck", role line "Founder and Product Lead. Motion designer based in Kampala."
  - Toliva: name "Toliva", role line "Engineering and architecture."

### Terms & Conditions page

File: `src/app/(public)/terms/page.tsx` (new). Route: `/terms`. Server component.

Renders the `LegalPage` wrapper with `title="Terms and Conditions"` and `lastUpdated="April 2026"` (from the doc). Body content verbatim from the concept doc Terms section:
- Italic summary blurb ("Summary: Genius is a free, verified directory...").
- 12 numbered sections: Who We Are, Who These Terms Apply To, Your Account, Creative Profiles & Verification, Your Content, For Clients, What We're Not Responsible For, Misuse, Data & Privacy, Changes to These Terms, Governing Law, Contact.

### Privacy Policy page

File: `src/app/(public)/privacy/page.tsx` (new). Route: `/privacy`. Server component.

Renders the `LegalPage` wrapper with `title="Privacy Policy"` and `lastUpdated="April 2026"`. Body content verbatim from the concept doc Privacy Policy section:
- Plain-English blurb ("In plain English: We collect only what we need...").
- 11 numbered sections: Who We Are, What Data We Collect, Why We Collect It, Legal Basis for Processing, Who We Share Data With, How Long We Keep Your Data, Your Rights, Cookies, Data Security, Changes to This Policy, Contact.

## Components

### `FaqAccordion`

File: `src/components/about/faq-accordion.tsx`. Client component (`"use client"`).

Built on `@base-ui/react/accordion` (same library already wrapped by `src/components/ui/dropdown-menu.tsx`). Accepts a typed array of items:

```ts
interface FaqItem {
  question: string;
  answer: React.ReactNode;
}
```

Renders each item as an accordion row: a trigger button showing the question and a chevron that rotates on open, and a collapsible panel showing the answer. Multiple items may be open at once (Base UI default). Styling: rows separated by `border-b border-kelele-gray-border`, question in `font-heading` semibold, answer in `text-kelele-gray-mid leading-relaxed`.

The five FAQ items are defined as data inside the About page (server component) and passed to `FaqAccordion`. Answers that contain the `/apply` link are passed as JSX `React.ReactNode`.

### `LegalPage`

File: `src/components/content/legal-page.tsx`. Server component.

Thin presentational wrapper for the two legal pages:

```ts
interface LegalPageProps {
  title: string;
  lastUpdated: string;
  children: React.ReactNode;
}
```

Renders a centered `max-w-[720px] px-6 py-16` column: an `h1` title, a small `text-kelele-gray-mid` "Last updated: {lastUpdated}" line, then `children`. The terms/privacy pages supply their section content as children (heading + paragraph JSX). The wrapper exists only to keep the two pages visually consistent without duplicating the column/heading scaffold.

## Data Flow

All three pages are static content. The About page renders the FAQ data into the `FaqAccordion` client component; the only interactivity is local accordion open/close state owned by Base UI. No data fetching, no stores, no async. The legal pages are fully static server components.

## Error Handling

No I/O, no async, no user input. No error states. The `/apply` link is an internal route that already exists.

## Routing

`/about`, `/terms`, `/privacy` all live in the existing `(public)` route group, so they render inside `AppShell` (TopNav + noise background) without `AuthGate`. Anonymous visitors can reach all three. With the footer deferred, `/terms` and `/privacy` are reachable by direct URL only; nothing links to them yet. They will be linked from the footer when it is built.

## Testing

Manual verification (no automated UI tests in this codebase):

1. `npx tsc --noEmit` passes.
2. `npm run build` succeeds; `/about`, `/terms`, `/privacy` appear as static routes.
3. Visit `/about` signed out: intro, FAQ, and team section all render. No redirect to `/login`.
4. Click each FAQ row: it expands and collapses. The "Apply" link in Q4 navigates to `/apply`.
5. Visit `/terms` and `/privacy` signed out: full content renders inside the app shell.
6. Confirm TopNav "About" link highlights as active on `/about`.

## File-level Changes Summary

**Created:**
- `src/components/about/faq-accordion.tsx`
- `src/components/content/legal-page.tsx`
- `src/app/(public)/terms/page.tsx`
- `src/app/(public)/privacy/page.tsx`

**Modified:**
- `src/app/(public)/about/page.tsx` (rewrite from stub to full page)

**Deleted:** none.

## Open Questions

None. All copy and structure decisions are captured above.
