"use client";

import { create } from "zustand";
import type { PriceRange } from "@/types/creator";

export type DirectoryView = "projects" | "people";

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
