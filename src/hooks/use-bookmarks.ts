"use client";

import { useCallback } from "react";
import {
  arrayRemove,
  arrayUnion,
  doc,
  updateDoc,
} from "firebase/firestore";
import { toast } from "sonner";
import { db } from "@/lib/firebase/client";
import { useAuthStore, useCurrentUser } from "@/stores/auth";
import { useSignInPrompt } from "@/stores/sign-in-prompt";

export function useBookmarks() {
  const user = useCurrentUser();
  const firebaseUser = useAuthStore((s) => s.firebaseUser);
  const loading = useAuthStore((s) => s.loading);
  const bookmarks = new Set(user?.bookmarks ?? []);

  const toggle = useCallback(
    async (creatorId: string) => {
      if (!firebaseUser) {
        useSignInPrompt.getState().show("save");
        return;
      }
      // Signed in, but the profile record that holds saved creators is not
      // here. Say so rather than offer a sign-in that would change nothing.
      if (!user) {
        if (loading) {
          toast.info("Your account is still loading. Try again in a moment.");
        } else {
          console.error("[bookmarks] signed in but no profile record", firebaseUser.uid);
          toast.error("Your account could not be loaded. Refresh the page and try again.");
        }
        return;
      }
      const ref = doc(db, "users", user.uid);
      const isBookmarked = (user.bookmarks ?? []).includes(creatorId);
      try {
        await updateDoc(ref, {
          bookmarks: isBookmarked
            ? arrayRemove(creatorId)
            : arrayUnion(creatorId),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed";
        toast.error(`Could not update bookmark: ${msg}`);
      }
    },
    [user, firebaseUser, loading],
  );

  const isBookmarked = useCallback(
    (creatorId: string) => bookmarks.has(creatorId),
    [bookmarks],
  );

  return { isBookmarked, toggle, canBookmark: !!user };
}
