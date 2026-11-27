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
import { useCurrentUser } from "@/stores/auth";
import { useSignInPrompt } from "@/stores/sign-in-prompt";

export function useBookmarks() {
  const user = useCurrentUser();
  const bookmarks = new Set(user?.bookmarks ?? []);

  const toggle = useCallback(
    async (creatorId: string) => {
      if (!user) {
        useSignInPrompt.getState().show("save");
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
    [user],
  );

  const isBookmarked = useCallback(
    (creatorId: string) => bookmarks.has(creatorId),
    [bookmarks],
  );

  return { isBookmarked, toggle, canBookmark: !!user };
}
