"use client";

import { useEffect, useState } from "react";
import {
  Compass,
  Filter as FilterIcon,
  RefreshCcw,
  Search,
  Shuffle,
} from "lucide-react";
import { PeopleCard } from "./people-card";
import { ActiveFilter } from "./active-filter";
import { GuideWizard } from "./guide-wizard";
import { useFilterStore } from "@/stores/filters";
import { useFilteredCreators } from "@/hooks/use-filtered-creators";
import { useQueryClient } from "@tanstack/react-query";

export function Directory() {
  const [guideOpen, setGuideOpen] = useState(false);

  const search = useFilterStore((s) => s.search);
  const skill = useFilterStore((s) => s.skill);
  const location = useFilterStore((s) => s.location);
  const level = useFilterStore((s) => s.level);
  const price = useFilterStore((s) => s.price);
  const showGuide = useFilterStore((s) => s.showGuide);
  const setSearch = useFilterStore((s) => s.setSearch);
  const setSkill = useFilterStore((s) => s.setSkill);
  const setLocation = useFilterStore((s) => s.setLocation);
  const setLevel = useFilterStore((s) => s.setLevel);
  const setPrice = useFilterStore((s) => s.setPrice);
  const clearFilters = useFilterStore((s) => s.clearFilters);
  const shuffle = useFilterStore((s) => s.shuffle);
  const hideGuide = useFilterStore((s) => s.hideGuide);

  const { creators, isLoading } = useFilteredCreators();
  const qc = useQueryClient();

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (localStorage.getItem("kelele.guide.shown") === "1") return;
    setGuideOpen(true);
    localStorage.setItem("kelele.guide.shown", "1");
    hideGuide();
  }, [hideGuide]);

  const hasActiveFilters =
    !!skill || !!location || level !== null || !!price;

  const levelLabel =
    level === 3 ? "Expert" : level === 2 ? "Skilled" : "Emerging";
  const priceLabelMap = { budget: "Budget", mid: "Mid-range", premium: "Premium" };

  return (
    <>
      <div
        className="fixed inset-0 -z-10 pointer-events-none opacity-[0.35] bg-[url('/images/noise-light3.png')] bg-cover bg-center"
        aria-hidden
      />
      <div className="sticky top-[60px] z-30 bg-white border-b border-kelele-gray-border">
        <div className="mx-auto max-w-[1200px] px-6 pt-3.5 pb-2.5 flex items-center gap-3">
          <div className="flex-1 flex items-center px-3.5 rounded-[10px] bg-kelele-gray-light border border-kelele-gray-border">
            <Search size={20} className="text-kelele-gray-mid shrink-0" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Kelele…"
              className="flex-1 bg-transparent py-3 px-2.5 text-sm focus:outline-none placeholder:text-kelele-gray-mid"
            />
          </div>

          <IconButton
            onClick={() => setGuideOpen(true)}
            label="Find your match"
            tone="pink"
          >
            <Compass size={18} />
          </IconButton>
          <IconButton onClick={shuffle} label="Shuffle">
            <Shuffle size={18} />
          </IconButton>
          <IconButton
            onClick={() =>
              qc.invalidateQueries({ queryKey: ["creators"] })
            }
            label="Refresh"
          >
            <RefreshCcw size={18} />
          </IconButton>
        </div>

        {hasActiveFilters && (
          <div className="mx-auto max-w-[1200px] px-6 pb-2.5 flex items-center gap-2">
            <FilterIcon size={16} className="text-kelele-gray-mid" />
            <div className="flex-1 flex items-center gap-2 overflow-x-auto">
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
            </div>
            <button
              type="button"
              onClick={clearFilters}
              className="text-sm font-medium text-kelele-pink hover:underline shrink-0"
            >
              Clear all
            </button>
          </div>
        )}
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

function IconButton({
  onClick,
  label,
  tone = "neutral",
  children,
}: {
  onClick: () => void;
  label: string;
  tone?: "neutral" | "pink";
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={
        tone === "pink"
          ? "w-10 h-10 rounded-lg flex items-center justify-center bg-kelele-pink-glow text-kelele-pink hover:bg-kelele-pink/10 transition-colors"
          : "w-10 h-10 rounded-lg flex items-center justify-center bg-kelele-gray-light text-kelele-dark hover:bg-kelele-gray-border transition-colors"
      }
    >
      {children}
    </button>
  );
}
