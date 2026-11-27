"use client";

import { create } from "zustand";
import {
  onAuthStateChanged,
  type User as FirebaseUser,
} from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "@/lib/firebase/client";
import { userFromFirestore, type AppUser } from "@/types/user";

interface AuthState {
  firebaseUser: FirebaseUser | null;
  appUser: AppUser | null;
  loading: boolean;
  _initialized: boolean;
  _unsubProfile: (() => void) | null;

  init: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  firebaseUser: null,
  appUser: null,
  loading: true,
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

}));

export function useCurrentUser(): AppUser | null {
  return useAuthStore((s) => s.appUser);
}
