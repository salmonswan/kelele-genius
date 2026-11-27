"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useAuthStore } from "@/stores/auth";
import { useSignInPrompt } from "@/stores/sign-in-prompt";
import { timedPromptDelay } from "@/lib/auth/timed-prompt";
import { galleryReachedAt, isTimedPromptDone } from "@/lib/visit";

// Opens the sign-in popup by itself, once, 30 seconds after a visitor first
// reaches the gallery. Renders nothing.
export function TimedSignInPrompt() {
  const pathname = usePathname() ?? "/";
  // firebaseUser, not appUser: a slow profile load must not look signed out.
  const signedIn = useAuthStore((s) => s.firebaseUser !== null);
  const authLoading = useAuthStore((s) => s.loading);
  const popupOpen = useSignInPrompt((s) => s.open);

  useEffect(() => {
    const delay = timedPromptDelay({
      now: Date.now(),
      reachedAt: galleryReachedAt(),
      done: isTimedPromptDone(),
      signedIn,
      authLoading,
      popupOpen,
      pathname,
    });
    if (delay === null) return;
    const id = setTimeout(() => useSignInPrompt.getState().show("timer"), delay);
    return () => clearTimeout(id);
  }, [pathname, signedIn, authLoading, popupOpen]);

  return null;
}
