# Toby Light Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring the Next.js Gallery shell closer to Toby's "Home Light" mockup: new nav links, dropdown-based filter row, public marketing routes, shared app shell with continuous noise background.

**Architecture:** Approach A (targeted in-place patches). Extract a shared `<AppShell>` so the same TopNav + background work in both auth-gated and public route groups. Replace the icon-button filter row in `Directory` with five `FilterDropdown` pills sharing one new component. No changes to `PeopleCard` or backend.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Tailwind v4, Zustand, Base UI dropdown primitive, TanStack Query.

**Spec:** `docs/superpowers/specs/2026-05-20-toby-redesign-design.md`

**Verification model:** This codebase has no automated UI tests. Each task ends with `npx tsc --noEmit` for type safety plus a manual browser check via the dev server. The user verifies behavior in the browser before each commit.

---

### Task 1: Add `discipline` field to filter store

**Files:**
- Modify: `src/stores/filters.ts`

- [ ] **Step 1: Add `discipline` field and setter**

Edit `src/stores/filters.ts`. The current shape stores `skill, location, level, price` with matching setters. Add a `discipline: string | null` field, a `setDiscipline` setter, and include it in `clearFilters`.

Replace lines 8-27 (interface) with:

```ts
interface FilterState {
  search: string;
  discipline: string | null;
  skill: string | null;
  location: string | null;
  level: number | null;
  price: PriceRange | null;
  view: DirectoryView;
  shuffleSeed: number;
  showGuide: boolean;

  setSearch: (v: string) => void;
  setDiscipline: (v: string | null) => void;
  setSkill: (v: string | null) => void;
  setLocation: (v: string | null) => void;
  setLevel: (v: number | null) => void;
  setPrice: (v: PriceRange | null) => void;
  setView: (v: DirectoryView) => void;
  shuffle: () => void;
  hideGuide: () => void;
  clearFilters: () => void;
}
```

Replace the store body (lines 29-49) with:

```ts
export const useFilterStore = create<FilterState>((set) => ({
  search: "",
  discipline: null,
  skill: null,
  location: null,
  level: null,
  price: null,
  view: "people",
  shuffleSeed: 0,
  showGuide: false,

  setSearch: (v) => set({ search: v }),
  setDiscipline: (v) => set({ discipline: v }),
  setSkill: (v) => set({ skill: v }),
  setLocation: (v) => set({ location: v }),
  setLevel: (v) => set({ level: v }),
  setPrice: (v) => set({ price: v }),
  setView: (v) => set({ view: v }),
  shuffle: () => set({ shuffleSeed: Date.now() }),
  hideGuide: () => set({ showGuide: false }),
  clearFilters: () =>
    set({ discipline: null, skill: null, location: null, level: null, price: null }),
}));
```

- [ ] **Step 2: Type-check**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 3: Commit**

```bash
cd /home/phi/Documents/zen314/2026/kelele_web_next
git add src/stores/filters.ts
git commit -m "Add discipline filter field to filter store"
```

---

### Task 2: Apply discipline filter in `useFilteredCreators` and `useFilteredProjects`

**Files:**
- Modify: `src/hooks/use-filtered-creators.ts`

- [ ] **Step 1: Read the file to confirm current structure**

Already known structure: two hooks (`useFilteredCreators` and `useFilteredProjects`) both read `skill, location, level, price` from the store and filter. We add `discipline` to both.

- [ ] **Step 2: Add discipline filter to `useFilteredCreators`**

In `src/hooks/use-filtered-creators.ts`, inside `useFilteredCreators` (around line 48-86):

Add after line 51 (`const skill = useFilterStore((s) => s.skill);`):

```ts
const discipline = useFilterStore((s) => s.discipline);
```

Inside the filter callback (around line 65, after `matchSkill`):

```ts
const matchDiscipline =
  !discipline || c.mainSkill.discipline === discipline;
```

Add `matchDiscipline` to the final `return` (around line 74-80):

```ts
return (
  matchQuery &&
  matchDiscipline &&
  matchSkill &&
  matchLocation &&
  matchLevel &&
  matchPrice
);
```

Add `discipline` to the `useMemo` dependency array (around line 83):

```ts
}, [creators, search, discipline, skill, location, level, price, seed]);
```

- [ ] **Step 3: Mirror in `useFilteredProjects`**

In the same file, repeat for `useFilteredProjects` (around line 93-137):

- Add `const discipline = useFilterStore((s) => s.discipline);` next to the other selectors.
- Add `const matchDiscipline = !discipline || c.mainSkill.discipline === discipline;` inside the inner loop.
- Add `matchDiscipline` to the if-condition.
- Add `discipline` to the dependency array.

- [ ] **Step 4: Type-check**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 5: Commit**

```bash
cd /home/phi/Documents/zen314/2026/kelele_web_next
git add src/hooks/use-filtered-creators.ts
git commit -m "Filter creators and projects by discipline"
```

---

### Task 3: Add `useDisciplines` and `useSpecifications` helper hooks

**Files:**
- Modify: `src/hooks/use-filtered-creators.ts`

- [ ] **Step 1: Add helpers**

Append at the end of `src/hooks/use-filtered-creators.ts`, after `useLocations`:

```ts
export function useDisciplines(): string[] {
  const { creators } = useVerifiedCreators();
  return useMemo(() => {
    const set = new Set<string>();
    creators.forEach((c) => {
      if (c.mainSkill.discipline) set.add(c.mainSkill.discipline);
    });
    return [...set].sort();
  }, [creators]);
}

export function useSpecifications(discipline: string | null): string[] {
  const { creators } = useVerifiedCreators();
  return useMemo(() => {
    const set = new Set<string>();
    creators.forEach((c) => {
      const matches = !discipline || c.mainSkill.discipline === discipline;
      if (matches && c.mainSkill.specification) {
        set.add(c.mainSkill.specification);
      }
    });
    return [...set].sort();
  }, [creators, discipline]);
}
```

- [ ] **Step 2: Type-check**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 3: Commit**

```bash
cd /home/phi/Documents/zen314/2026/kelele_web_next
git add src/hooks/use-filtered-creators.ts
git commit -m "Add useDisciplines and useSpecifications hooks"
```

---

### Task 4: Build the shared `FilterDropdown` component

**Files:**
- Create: `src/components/directory/filter-dropdown.tsx`

- [ ] **Step 1: Create the file**

Write `src/components/directory/filter-dropdown.tsx`:

```tsx
"use client";

import { ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface FilterDropdownOption {
  value: string;
  label: string;
}

interface FilterDropdownProps {
  label: string;
  value: string | null;
  options: ReadonlyArray<FilterDropdownOption>;
  onChange: (value: string | null) => void;
  displayValue?: (value: string) => string;
}

export function FilterDropdown({
  label,
  value,
  options,
  onChange,
  displayValue,
}: FilterDropdownProps) {
  const display = value
    ? displayValue
      ? displayValue(value)
      : (options.find((o) => o.value === value)?.label ?? value)
    : label;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="inline-flex items-center gap-1.5 px-4 h-9 rounded-full bg-kelele-pink-glow text-kelele-pink text-sm font-semibold hover:bg-kelele-pink/10 transition-colors"
        aria-label={label}
      >
        <span>{display}</span>
        <ChevronDown size={14} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-48">
        {options.length === 0 ? (
          <DropdownMenuItem disabled>No options</DropdownMenuItem>
        ) : (
          <>
            {value && (
              <DropdownMenuItem onClick={() => onChange(null)}>
                Clear {label.toLowerCase()}
              </DropdownMenuItem>
            )}
            {options.map((o) => (
              <DropdownMenuItem
                key={o.value}
                onClick={() => onChange(o.value === value ? null : o.value)}
                className={
                  o.value === value
                    ? "bg-kelele-pink-glow text-kelele-pink font-semibold"
                    : ""
                }
              >
                {o.label}
              </DropdownMenuItem>
            ))}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
```

- [ ] **Step 2: Type-check**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 3: Commit**

```bash
cd /home/phi/Documents/zen314/2026/kelele_web_next
git add src/components/directory/filter-dropdown.tsx
git commit -m "Add shared FilterDropdown component"
```

---

### Task 5: Restyle `ActiveFilter` to outlined pink pill

**Files:**
- Modify: `src/components/directory/active-filter.tsx`

- [ ] **Step 1: Replace the full file**

Write `src/components/directory/active-filter.tsx`:

```tsx
"use client";

import { X } from "lucide-react";

export function ActiveFilter({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => void;
}) {
  return (
    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-kelele-pink/40 text-sm font-medium text-kelele-pink">
      {label}
      <button
        type="button"
        onClick={onRemove}
        className="hover:bg-kelele-pink-glow rounded-full p-0.5"
        aria-label={`Remove ${label}`}
      >
        <X size={12} />
      </button>
    </span>
  );
}
```

- [ ] **Step 2: Type-check**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 3: Commit**

```bash
cd /home/phi/Documents/zen314/2026/kelele_web_next
git add src/components/directory/active-filter.tsx
git commit -m "Restyle active filter chip to outlined pink pill"
```

---

### Task 6: Rewrite the `Directory` filter row

**Files:**
- Modify: `src/components/directory/directory.tsx`

- [ ] **Step 1: Replace the full file**

Write `src/components/directory/directory.tsx`:

```tsx
"use client";

import { useState } from "react";
import { Compass, Search } from "lucide-react";
import { PeopleCard } from "./people-card";
import { ActiveFilter } from "./active-filter";
import { FilterDropdown } from "./filter-dropdown";
import { GuideWizard } from "./guide-wizard";
import { useFilterStore } from "@/stores/filters";
import {
  useDisciplines,
  useFilteredCreators,
  useLocations,
  useSpecifications,
} from "@/hooks/use-filtered-creators";

const LEVEL_OPTIONS = [
  { value: "1", label: "Emerging" },
  { value: "2", label: "Skilled" },
  { value: "3", label: "Expert" },
] as const;

const PRICE_OPTIONS = [
  { value: "budget", label: "Budget" },
  { value: "mid", label: "Mid-range" },
  { value: "premium", label: "Premium" },
] as const;

export function Directory() {
  const [guideOpen, setGuideOpen] = useState(false);

  const search = useFilterStore((s) => s.search);
  const discipline = useFilterStore((s) => s.discipline);
  const skill = useFilterStore((s) => s.skill);
  const location = useFilterStore((s) => s.location);
  const level = useFilterStore((s) => s.level);
  const price = useFilterStore((s) => s.price);
  const setSearch = useFilterStore((s) => s.setSearch);
  const setDiscipline = useFilterStore((s) => s.setDiscipline);
  const setSkill = useFilterStore((s) => s.setSkill);
  const setLocation = useFilterStore((s) => s.setLocation);
  const setLevel = useFilterStore((s) => s.setLevel);
  const setPrice = useFilterStore((s) => s.setPrice);
  const clearFilters = useFilterStore((s) => s.clearFilters);
  const shuffle = useFilterStore((s) => s.shuffle);

  const { creators, isLoading } = useFilteredCreators();
  const disciplines = useDisciplines();
  const specifications = useSpecifications(discipline);
  const locations = useLocations();

  const hasActiveFilters =
    !!discipline || !!skill || !!location || level !== null || !!price;

  const levelLabel =
    level === 3 ? "Expert" : level === 2 ? "Skilled" : "Emerging";
  const priceLabelMap = {
    budget: "Budget",
    mid: "Mid-range",
    premium: "Premium",
  };

  return (
    <>
      <div className="mx-auto max-w-[1200px] px-6 pt-6">
        <div className="bg-white rounded-2xl border border-kelele-gray-border shadow-[0_1px_3px_rgba(0,0,0,0.04)] p-4 flex flex-col gap-3">
          <div className="flex items-center px-3.5 rounded-full bg-kelele-gray-light border border-kelele-gray-border">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Type to search"
              className="flex-1 bg-transparent py-3 px-2.5 text-sm focus:outline-none placeholder:text-kelele-gray-mid"
            />
            <Search size={20} className="text-kelele-gray-mid shrink-0" />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <FilterDropdown
              label="Speciality"
              value={discipline}
              options={disciplines.map((d) => ({ value: d, label: d }))}
              onChange={setDiscipline}
            />
            <FilterDropdown
              label="Skills"
              value={skill}
              options={specifications.map((s) => ({ value: s, label: s }))}
              onChange={setSkill}
            />
            <FilterDropdown
              label="Location"
              value={location}
              options={locations.map((l) => ({ value: l, label: l }))}
              onChange={setLocation}
            />
            <FilterDropdown
              label="Level"
              value={level === null ? null : String(level)}
              options={LEVEL_OPTIONS.map((o) => ({ ...o }))}
              onChange={(v) => setLevel(v === null ? null : Number(v))}
            />
            <FilterDropdown
              label="Price"
              value={price}
              options={PRICE_OPTIONS.map((o) => ({ ...o }))}
              onChange={(v) =>
                setPrice(v === null ? null : (v as "budget" | "mid" | "premium"))
              }
            />

            <div className="flex-1" />

            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              title="Find your match"
              aria-label="Find your match"
              className="w-9 h-9 rounded-full flex items-center justify-center bg-kelele-pink-glow text-kelele-pink hover:bg-kelele-pink/10 transition-colors"
            >
              <Compass size={16} />
            </button>
            <button
              type="button"
              onClick={shuffle}
              className="px-5 h-9 rounded-full bg-kelele-dark text-white text-sm font-semibold hover:bg-kelele-dark/90 transition-colors"
            >
              Surprise me
            </button>
          </div>

          {hasActiveFilters && (
            <div className="flex items-center gap-2 flex-wrap pt-1">
              {discipline && (
                <ActiveFilter
                  label={discipline}
                  onRemove={() => setDiscipline(null)}
                />
              )}
              {skill && (
                <ActiveFilter label={skill} onRemove={() => setSkill(null)} />
              )}
              {location && (
                <ActiveFilter
                  label={location}
                  onRemove={() => setLocation(null)}
                />
              )}
              {level !== null && (
                <ActiveFilter
                  label={levelLabel}
                  onRemove={() => setLevel(null)}
                />
              )}
              {price && (
                <ActiveFilter
                  label={priceLabelMap[price]}
                  onRemove={() => setPrice(null)}
                />
              )}
              <button
                type="button"
                onClick={clearFilters}
                className="text-sm font-medium text-kelele-pink hover:underline"
              >
                Clear
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-[1200px] px-6 py-6">
        {isLoading && creators.length === 0 ? (
          <div className="py-16 flex justify-center">
            <div className="h-8 w-8 border-2 border-kelele-pink border-t-transparent rounded-full animate-spin" />
          </div>
        ) : creators.length === 0 ? (
          <div className="py-16 text-center text-kelele-gray-mid">
            No creators match your search
          </div>
        ) : (
          <>
            <div className="pb-3 text-sm text-kelele-gray-mid">
              {creators.length} creator{creators.length !== 1 && "s"}
            </div>
            <div className="grid gap-5 grid-cols-[repeat(auto-fill,minmax(240px,1fr))]">
              {creators.map((c) => (
                <PeopleCard key={c.id} creator={c} />
              ))}
            </div>
          </>
        )}
      </div>

      <GuideWizard open={guideOpen} onOpenChange={setGuideOpen} />
    </>
  );
}
```

Notes:
- The fixed noise background block is removed; it moves to `AppShell` in Task 7.
- The Refresh icon button is removed (TanStack Query handles staleness).
- The sticky behavior is dropped this round (Toby's mockup shows the filter panel scrolling with the page).

- [ ] **Step 2: Type-check**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 3: Manual visual check**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npm run dev`

Open `http://localhost:3000/` (sign in if redirected). Confirm:
- White rounded panel holds the search input, dropdown row, and (when active) chips.
- Five pink dropdown pills: Speciality, Skills, Location, Level, Price.
- Compass icon to the right of the dropdowns; dark "Surprise me" button at the far right.
- Pick a Speciality option; verify the chip appears below; verify the grid filters.
- Click X on the chip; verify the chip removes.
- Click "Clear"; verify all filters reset.

- [ ] **Step 4: Commit**

```bash
cd /home/phi/Documents/zen314/2026/kelele_web_next
git add src/components/directory/directory.tsx
git commit -m "Rebuild Directory filter row with dropdowns and Surprise me CTA"
```

---

### Task 7: Build the shared `AppShell` component and lift noise background

**Files:**
- Create: `src/components/app-shell/app-shell.tsx`

- [ ] **Step 1: Create the file**

Write `src/components/app-shell/app-shell.tsx`:

```tsx
import { TopNav } from "@/components/app-shell/top-nav";

export function AppShell({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal?: React.ReactNode;
}) {
  return (
    <>
      <div
        className="fixed inset-0 -z-10 pointer-events-none opacity-[0.35] bg-[url('/images/noise-light3.png')] bg-cover bg-center"
        aria-hidden
      />
      <div className="min-h-screen flex flex-col">
        <TopNav />
        <main className="flex-1">{children}</main>
        {modal}
      </div>
    </>
  );
}
```

- [ ] **Step 2: Type-check**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 3: Commit**

```bash
cd /home/phi/Documents/zen314/2026/kelele_web_next
git add src/components/app-shell/app-shell.tsx
git commit -m "Add shared AppShell component with noise background"
```

---

### Task 8: Use `AppShell` in the `(app)` layout

**Files:**
- Modify: `src/app/(app)/layout.tsx`

- [ ] **Step 1: Replace the file**

Write `src/app/(app)/layout.tsx`:

```tsx
import { AppShell } from "@/components/app-shell/app-shell";
import { AuthGate } from "@/components/auth/auth-gate";

export default function AppShellLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  return (
    <AuthGate>
      <AppShell modal={modal}>{children}</AppShell>
    </AuthGate>
  );
}
```

- [ ] **Step 2: Type-check**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 3: Manual visual check**

Refresh `http://localhost:3000/`. Confirm:
- Page renders normally with TopNav and Gallery grid.
- Noise texture is visible behind the TopNav AND across the full page (previously only behind cards).
- No layout breakage.

- [ ] **Step 4: Commit**

```bash
cd /home/phi/Documents/zen314/2026/kelele_web_next
git add src/app/\(app\)/layout.tsx
git commit -m "Use AppShell in app layout"
```

---

### Task 9: Add ABOUT and BLOG nav links; dark Sign-in pill

**Files:**
- Modify: `src/components/app-shell/top-nav.tsx`

- [ ] **Step 1: Add nav links**

In `src/components/app-shell/top-nav.tsx`, locate the centered `<nav>` block (around lines 49-69). After the Gallery `<NavLink>` (line 50-52) and before the dashboard/admin conditionals, add ABOUT and BLOG:

Replace the `<nav>` block with:

```tsx
<nav className="hidden md:flex flex-1 items-center justify-center gap-1">
  <NavLink href="/" active={pathname === "/"}>
    Gallery
  </NavLink>
  <NavLink href="/about" active={pathname?.startsWith("/about") ?? false}>
    About
  </NavLink>
  <NavLink href="/blog" active={pathname?.startsWith("/blog") ?? false}>
    Blog
  </NavLink>
  {user && !user.isGuest && (
    <NavLink
      href="/dashboard"
      active={pathname?.startsWith("/dashboard") ?? false}
    >
      Dashboard
    </NavLink>
  )}
  {user?.role === "admin" && (
    <NavLink
      href="/admin"
      active={pathname?.startsWith("/admin") ?? false}
    >
      Admin
    </NavLink>
  )}
</nav>
```

- [ ] **Step 2: Recolor Sign-in pill to dark**

In the same file, locate the logged-out Sign-in `<Link>` (around lines 108-113). Replace it with:

```tsx
<Link
  href="/login"
  className="px-4 py-2 rounded-[10px] bg-kelele-dark text-white font-semibold text-sm hover:bg-kelele-dark/90 transition-colors"
>
  Sign in
</Link>
```

- [ ] **Step 3: Type-check**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 4: Manual visual check**

Refresh `http://localhost:3000/`. Confirm:
- Top nav shows: Gallery, About, Blog (and Dashboard / Admin if signed in with right role).
- Sign out; confirm Sign-in pill is dark/black (not pink).

- [ ] **Step 5: Commit**

```bash
cd /home/phi/Documents/zen314/2026/kelele_web_next
git add src/components/app-shell/top-nav.tsx
git commit -m "Add About and Blog nav links; dark Sign-in pill"
```

---

### Task 10: Public route group and `/about` page

**Files:**
- Create: `src/app/(public)/layout.tsx`
- Create: `src/app/(public)/about/page.tsx`

- [ ] **Step 1: Create the public layout**

Write `src/app/(public)/layout.tsx`:

```tsx
import { AppShell } from "@/components/app-shell/app-shell";

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppShell>{children}</AppShell>;
}
```

- [ ] **Step 2: Create the about page**

Write `src/app/(public)/about/page.tsx`:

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

- [ ] **Step 3: Type-check**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 4: Manual visual check**

Sign out. Visit `http://localhost:3000/about` directly. Confirm:
- Page renders with TopNav and noise background.
- No redirect to `/login`.
- The About link in the nav is highlighted as active.

- [ ] **Step 5: Commit**

```bash
cd /home/phi/Documents/zen314/2026/kelele_web_next
git add 'src/app/(public)'
git commit -m "Add public route group with About page"
```

---

### Task 11: `/blog` stub page

**Files:**
- Create: `src/app/(public)/blog/page.tsx`

- [ ] **Step 1: Create the file**

Write `src/app/(public)/blog/page.tsx`:

```tsx
export default function BlogPage() {
  return (
    <div className="mx-auto max-w-[720px] px-6 py-16">
      <h1 className="font-heading font-bold text-3xl text-kelele-dark">
        Blog
      </h1>
      <p className="mt-4 text-kelele-gray-mid leading-relaxed">
        Coming soon.
      </p>
    </div>
  );
}
```

- [ ] **Step 2: Type-check**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 3: Manual visual check**

While signed out, visit `http://localhost:3000/blog`. Confirm:
- Page renders with TopNav and noise background.
- No redirect to `/login`.
- Blog link in the nav highlights as active.

Also confirm AuthGate still works: visit `/dashboard` while signed out. Expected: redirect to `/login`.

- [ ] **Step 4: Commit**

```bash
cd /home/phi/Documents/zen314/2026/kelele_web_next
git add 'src/app/(public)/blog'
git commit -m "Add Blog stub page"
```

---

### Task 12: Final end-to-end verification

**Files:** none (verification only)

- [ ] **Step 1: Full type check**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 2: Production build smoke**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npm run build`
Expected: build succeeds with no errors.

- [ ] **Step 3: Manual UX pass**

Restart dev server. Walk through:

1. Signed-out: visit `/` -> redirected to `/login`.
2. Signed-out: visit `/about` -> renders, no redirect.
3. Signed-out: visit `/blog` -> renders, no redirect.
4. Sign in. Land on `/`.
5. Top nav: Gallery (active), About, Blog visible.
6. Filter row: pick Speciality "Photography" -> chip appears, grid filters.
7. Pick Skills option (specifications scoped to Photography) -> second chip appears.
8. Pick Location, Level, Price -> all chips appear.
9. Click X on Level chip -> chip removes, others remain.
10. Click "Clear" -> all chips removed.
11. Click Surprise me -> grid reshuffles.
12. Click Compass icon -> GuideWizard opens.
13. Noise texture visible behind TopNav across all pages.
14. Sign out -> Sign-in pill is dark.

- [ ] **Step 4: No commit needed (verification only)**

---

## Deployment (after plan complete)

Once all tasks pass and changes are reviewed:

1. Push branch: `git push origin main` (or current branch).
2. Deploy to Contabo per project rules:
   ```bash
   rsync -avz --delete --exclude='node_modules' --exclude='.next' --exclude='.env*' --exclude='.git' \
     /home/phi/Documents/zen314/2026/kelele_web_next/ \
     root@144.91.109.129:/root/kelele_web_next/
   ssh root@144.91.109.129 'cd /root/kelele_web_next && docker build --no-cache -t kelele-web-next:latest .'
   ssh root@144.91.109.129 'docker stop kelele-web-next && docker rm kelele-web-next && docker run -d --name kelele-web-next -p 8003:3000 --restart unless-stopped -v /root/kelele-genius-sa.json:/app/kelele-genius-sa.json:ro -e FIREBASE_SERVICE_ACCOUNT_PATH=/app/kelele-genius-sa.json kelele-web-next:latest'
   ```
3. Smoke: `curl -sI https://kelele.zen314.com/about | head -1` -> expect `200`.
4. Manual browser check of staging.
