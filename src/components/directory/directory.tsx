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
