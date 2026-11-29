"use client";

import { create } from "zustand";
import {
  onAuthStateChanged,
  type User as FirebaseUser,
} from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "@/lib/firebase/client";
import { forgetStaleCookieCleared } from "@/lib/visit";
import { userFromFirestore, type AppUser } from "@/types/user";

interface AuthState {
  firebaseUser: FirebaseUser | null;
  appUser: AppUser | null;
  loading: boolean;
  /** Set while the top bar signs out, so AuthGate does not redirect first. */
  signingOut: boolean;
  _initialized: boolean;
  _unsubProfile: (() => void) | null;

  init: () => void;
  setSigningOut: (v: boolean) => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  firebaseUser: null,
  appUser: null,
  loading: true,
  signingOut: false,
  _initialized: false,
  _unsubProfile: null,

  init: () => {
    if (get()._initialized) return;
    set({ _initialized: true });

    onAuthStateChanged(auth, (fbUser) => {
      get()._unsubProfile?.();
      if (!fbUser) {
        set({
          firebaseUser: null,
          appUser: null,
          loading: false,
          _unsubProfile: null,
        });
        return;
      }
      forgetStaleCookieCleared();
      set({ firebaseUser: fbUser, loading: true });
      const unsub = onSnapshot(
        doc(db, "users", fbUser.uid),
        (snap) => {
          const data = snap.data();
          const appUser = data
            ? userFromFirestore(fbUser.uid, data as Record<string, unknown>)
            : null;
          set({ appUser, loading: false });
        },
        () => set({ appUser: null, loading: false }),
      );
      set({ _unsubProfile: unsub });
    });
  },

  setSigningOut: (v) => set({ signingOut: v }),

}));

export function useCurrentUser(): AppUser | null {
  return useAuthStore((s) => s.appUser);
}
