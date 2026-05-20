# Toby Light Redesign - Design Spec

**Date:** 2026-05-20
**Scope:** Next.js app at `kelele.zen314.com` (`kelele_web_next`)
**Reference:** `/home/phi/Downloads/Home Light.png` (mockup from Toby)
**Fidelity:** Match structure, refine details (not pixel-perfect)

## Goals

Bring the Gallery page chrome closer to Toby's mockup without touching the card design or the brand logo. Specifically:

1. Add ABOUT and BLOG nav links and restyle the Sign-in button.
2. Replace the icon-button filter row (Compass/Shuffle/Refresh) with a pink dropdown row plus a dark "Surprise me" CTA.
3. Restyle active-filter chips to pink-outlined pills with a `Clear` text link.
4. Add public `/about` and `/blog` stub pages reachable without sign-in.
5. Lift the noise background texture so it covers the full app surface (TopNav included).

## Non-Goals

- No changes to `PeopleCard` (current 1+2 collage already matches Toby's structure).
- No new logo asset; keep `kelelelogo25-black-web.png`.
- No new design tokens or primitives layer (approach A - targeted patches, not a rewrite).
- No changes to Firestore data model or any backend.
- No changes to authentication, routing redirects, or session handling beyond the new public route group.

## Architecture Changes

### Route groups

Split `src/app/(app)/` into two sibling groups that share a common shell:

```
src/app/
  (app)/
    layout.tsx       # AuthGate + AppShell
    page.tsx         # Gallery (Directory)
    dashboard/
    admin/
    profile/[id]/
    apply/
    @modal/          # existing intercepting profile modal
  (public)/
    layout.tsx       # AppShell only, no AuthGate
    about/
      page.tsx
    blog/
      page.tsx
```

Both layouts render a shared `<AppShell>` client component containing the TopNav and the fixed noise background. Only `(app)/layout.tsx` wraps its children in `<AuthGate>`.

`<AppShell>` is a new component in `src/components/app-shell/app-shell.tsx` that takes `children` and renders the TopNav, the fixed noise background, and the main flex container. It absorbs the JSX currently in `(app)/layout.tsx` below the AuthGate.

### Filter row

Restructure the sticky filter bar in `src/components/directory/directory.tsx` so it lives inside a single white `rounded-2xl` panel rather than a full-width strip.

New layout, top to bottom:

1. **Search input** - gray pill, search icon moved to the right.
2. **Dropdown row** - five pink-pill dropdowns sharing one new `FilterDropdown` component, plus the Compass icon button (unchanged behavior, kept as a small entry point) and the dark `Surprise me` button (rename + restyle of current `Shuffle`).
3. **Active filter chips row** - only renders when one or more filters is set. Pink-outlined chips with X. `Clear` becomes a pink text link.

The Refresh icon button is removed; TanStack Query auto-refresh covers the cases it served.

### New shared component: `FilterDropdown`

New file: `src/components/directory/filter-dropdown.tsx`.

Props:

```ts
interface FilterDropdownProps<T extends string> {
  label: string;
  value: T | null;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T | null) => void;
  tone?: "pink" | "dark";  // default "pink"
}
```

Built on the existing `DropdownMenu` primitive (`src/components/ui/dropdown-menu`). Pink tone has `bg-kelele-pink-glow` background, `text-kelele-pink` text, chevron icon, and rounded-full shape. Clicking an item calls `onChange`; clicking the already-selected item clears it (passes `null`).

Used by:

- **Speciality** - disciplines list (deduped from creators' `mainSkill.discipline`).
- **Skills** - specifications. Options are derived from creators whose discipline matches the current Speciality filter; if no Speciality is set, show all specifications across creators.
- **Location** - deduped from creators' `location` field.
- **Level** - fixed `Emerging / Skilled / Expert` (currently encoded as `level === 1 | 2 | 3` in the filter store).
- **Price** - fixed `Budget / Mid-range / Premium`.

### Filter store

`src/stores/filters.ts` already supports `search, skill, location, level, price`. The Speciality dropdown maps to a new `discipline` field; the Skills dropdown maps to the existing `skill` field (now interpreted as specification). Add `discipline: string | null` to the store with `setDiscipline` and include it in `clearFilters`. Update `useFilteredCreators` to also filter by `discipline` against `mainSkill.discipline`.

### Top nav

`src/components/app-shell/top-nav.tsx`:

- Add `<NavLink href="/about" />` and `<NavLink href="/blog" />` alongside Gallery in the centered nav cluster.
- Replace the pink Sign-in button with a dark pill: `bg-kelele-dark text-white hover:bg-kelele-dark/90` (or equivalent token). Keep the link target and label.
- No changes to the user dropdown menu, logo, or layout structure.

### Background

Move the noise background from `Directory` into `AppShell` so it sits under TopNav and all `(app)` + `(public)` content. The `Directory` component drops its own `<div className="fixed inset-0 -z-10 ...">` block.

## Data Flow (Filter row)

```
User selects a Speciality option
  → FilterDropdown.onChange("Photography")
  → useFilterStore.setDiscipline("Photography")
  → useFilteredCreators recomputes (filters by mainSkill.discipline === "Photography")
  → Skills dropdown re-reads the option list (now scoped to Photography specifications)
  → Active chips row re-renders with new "Photography" chip
  → Directory grid updates
```

Active chips behavior:

- Each chip's X calls the corresponding `setX(null)` on the store.
- `Clear` text link calls `clearFilters()`.
- Chip label uses the user-facing display: discipline string, specification string, location string, level label (`Emerging / Skilled / Expert`), price label (`Budget / Mid-range / Premium`).

## Public pages

`/about/page.tsx` and `/blog/page.tsx` render a centered single-column hero with title and a short placeholder paragraph. No data fetching, no client interactivity. Both are server components.

Sample structure (about):

```tsx
export default function AboutPage() {
  return (
    <div className="mx-auto max-w-[720px] px-6 py-16">
      <h1 className="font-heading font-bold text-3xl text-kelele-dark">
        About Kelele
      </h1>
      <p className="mt-4 text-kelele-gray-mid leading-relaxed">
        Coming soon.
      </p>
    </div>
  );
}
```

The `(public)/layout.tsx` is a server component that renders `<AppShell>` around children. No AuthGate.

## Error handling

- `FilterDropdown` is a pure controlled component; no async, no error states beyond an empty options list (renders a disabled item: "No options").
- Filter store mutations are synchronous Zustand actions; no error path.
- Public pages have no I/O, so no error states.
- TopNav rendering is unchanged; the existing logout error handling stays.

## Testing

Manual verification (this codebase has no automated UI tests):

1. **Top nav** - load `/`; confirm ABOUT, GALLERY, BLOG visible; clicking each navigates correctly. Sign-out, confirm Sign-in pill is dark.
2. **Filter row** - open `/`; select Speciality "Photography"; confirm Skills dropdown options reduce to photography specifications; confirm chips appear. Click chip X, confirm chip removes and filter clears. Click `Clear`, confirm all chips disappear and grid resets.
3. **Surprise me** - click button, confirm grid reshuffles.
4. **Compass** - click icon, confirm GuideWizard opens.
5. **Public pages** - sign out, navigate directly to `/about` and `/blog`; confirm pages render with TopNav and noise background, no redirect to `/login`.
6. **AuthGate parity** - sign out, navigate to `/dashboard`; confirm redirect to `/login` still works.
7. **TopNav background** - confirm noise texture is visible behind TopNav and across full page on `/`, `/about`, `/blog`.

## File-level changes summary

**Created:**

- `src/components/app-shell/app-shell.tsx`
- `src/components/directory/filter-dropdown.tsx`
- `src/app/(public)/layout.tsx`
- `src/app/(public)/about/page.tsx`
- `src/app/(public)/blog/page.tsx`

**Modified:**

- `src/app/(app)/layout.tsx` - render `<AppShell>` inside `<AuthGate>`; drop inline TopNav.
- `src/components/app-shell/top-nav.tsx` - add ABOUT/BLOG `NavLink`s; recolor Sign-in pill.
- `src/components/directory/directory.tsx` - replace icon-button row with `FilterDropdown` row + active-chips row inside a white `rounded-2xl` panel; remove inline noise background; rename Shuffle → Surprise me with dark styling.
- `src/components/directory/active-filter.tsx` - restyle to pink-outlined pill with X (if not already that shape).
- `src/stores/filters.ts` - add `discipline` field and setter; include in `clearFilters`.
- `src/hooks/use-filtered-creators.ts` - apply discipline filter.

**Deleted:** none.

## Open questions

None at spec time. All scoping decisions captured above.
