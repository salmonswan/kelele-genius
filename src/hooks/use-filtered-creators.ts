"use client";

import { useMemo } from "react";
import { useCreators } from "./use-creators";
import { useFilterStore } from "@/stores/filters";
import {
  experienceToLevel,
  type Creator,
  type PortfolioItem,
  type SkillEntry,
} from "@/types/creator";

// Deterministic PRNG for shuffle
function mulberry32(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled<T>(arr: readonly T[], seed: number): T[] {
  if (seed === 0) return [...arr];
  const out = [...arr];
  const rng = mulberry32(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function useVerifiedCreators() {
  const { creators, isLoading } = useCreators();
  const verified = useMemo(
    () =>
      creators.filter(
        (c) =>
          (c.status === "verified" || c.status === "verifiedEmerging") &&
          c.isPublic,
      ),
    [creators],
  );
  return { creators: verified, isLoading };
}

export function useFilteredCreators() {
  const { creators, isLoading } = useVerifiedCreators();
  const search = useFilterStore((s) => s.search);
  const skill = useFilterStore((s) => s.skill);
  const discipline = useFilterStore((s) => s.discipline);
  const location = useFilterStore((s) => s.location);
  const level = useFilterStore((s) => s.level);
  const price = useFilterStore((s) => s.price);
  const seed = useFilterStore((s) => s.shuffleSeed);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = creators.filter((c) => {
      const matchQuery =
        q.length === 0 ||
        c.name.toLowerCase().includes(q) ||
        c.mainSkill.discipline.toLowerCase().includes(q) ||
        c.bio.toLowerCase().includes(q);
      const matchDiscipline =
        !discipline || c.mainSkill.discipline === discipline;
      const matchSkill = !skill || hasSkill(c, skill);
      const matchLocation = !location || c.location === location;
      const matchLevel =
        level === null ||
        experienceToLevel(c.mainSkill.yearsOfExperience) === level;
      const matchPrice = !price || c.priceRange === price;
      return (
        matchQuery &&
        matchDiscipline &&
        matchSkill &&
        matchLocation &&
        matchLevel &&
        matchPrice
      );
    });
    return shuffled(list, seed);
  }, [creators, search, discipline, skill, location, level, price, seed]);

  return { creators: filtered, isLoading };
}

export interface ProjectEntry {
  project: PortfolioItem;
  creator: Creator;
}

export function useFilteredProjects() {
  const { creators, isLoading } = useVerifiedCreators();
  const search = useFilterStore((s) => s.search);
  const skill = useFilterStore((s) => s.skill);
  const discipline = useFilterStore((s) => s.discipline);
  const location = useFilterStore((s) => s.location);
  const level = useFilterStore((s) => s.level);
  const price = useFilterStore((s) => s.price);
  const seed = useFilterStore((s) => s.shuffleSeed);

  const entries = useMemo<ProjectEntry[]>(() => {
    const q = search.trim().toLowerCase();
    const list: ProjectEntry[] = [];
    for (const c of creators) {
      for (const p of c.portfolio) {
        const matchQuery =
          q.length === 0 ||
          p.title.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q) ||
          p.skill.toLowerCase().includes(q);
        const matchDiscipline =
          !discipline || c.mainSkill.discipline === discipline;
        const matchSkill =
          !skill ||
          p.skill === skill ||
          hasSkill(c, skill);
        const matchLocation = !location || c.location === location;
        const matchLevel =
          level === null ||
          experienceToLevel(c.mainSkill.yearsOfExperience) === level;
        const matchPrice = !price || c.priceRange === price;
        if (
          matchQuery &&
          matchDiscipline &&
          matchSkill &&
          matchLocation &&
          matchLevel &&
          matchPrice
        ) {
          list.push({ project: p, creator: c });
        }
      }
    }
    return shuffled(list, seed);
  }, [creators, search, discipline, skill, location, level, price, seed]);

  return { entries, isLoading };
}

export function useLocations(): string[] {
  const { creators } = useVerifiedCreators();
  return useMemo(() => {
    const set = new Set<string>();
    creators.forEach((c) => c.location && set.add(c.location));
    return [...set].sort();
  }, [creators]);
}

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
      if (matches) c.mainSkill.specifications.forEach((s) => set.add(s));
    });
    return [...set].sort();
  }, [creators, discipline]);
}

// The skill filter holds either a discipline (set by the guide) or a
// specialisation (set by the Skills dropdown, whose choices come from
// useSpecifications). Matching only disciplines made every specialisation
// pick come back empty.
function hasSkill(
  c: { mainSkill: SkillEntry; sideSkills: SkillEntry[] },
  skill: string,
): boolean {
  return [c.mainSkill, ...c.sideSkills].some(
    (s) => s.discipline === skill || s.specifications.includes(skill),
  );
}
