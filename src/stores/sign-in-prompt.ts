"use client";

import { create } from "zustand";
import { markTimedPromptDone } from "@/lib/visit";

export type SignInReason = "timer" | "contact" | "save" | "nav";

interface SignInPromptState {
  open: boolean;
  reason: SignInReason | null;
  show: (reason: SignInReason) => void;
  close: () => void;
  /** Bumped when the visitor first reaches the gallery, so the timer looks again. */
  galleryTick: number;
  noteGalleryReached: () => void;
}

export const useSignInPrompt = create<SignInPromptState>((set) => ({
  open: false,
  reason: null,
  // Any popup counts as the timed one, so a visitor who already saw it
  // from contact details or save is not shown a second one by the timer.
  show: (reason) => {
    markTimedPromptDone();
    set({ open: true, reason });
  },
  close: () => set({ open: false, reason: null }),
  galleryTick: 0,
  noteGalleryReached: () => set((s) => ({ galleryTick: s.galleryTick + 1 })),
}));
