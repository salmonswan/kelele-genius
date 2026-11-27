"use client";

import { useEffect, useReducer, useSyncExternalStore } from "react";
import { Directory } from "@/components/directory/directory";
import { LandingBackdrop } from "@/components/auth/landing-backdrop";
import { LandingCard } from "@/components/auth/landing-card";
import { useAuthStore } from "@/stores/auth";
import { useSignInPrompt } from "@/stores/sign-in-prompt";
import {
  hasExplored,
  isStaleCookieCleared,
  markExplored,
  markGalleryReached,
  markStaleCookieCleared,
} from "@/lib/visit";

const noSubscribe = () => () => {};

// The homepage. A signed-out visitor sees the landing card first, then the
// gallery once they press Explore. The visit memory is in sessionStorage, so
// it is read only after mount: the server and the first client render are both
// the spinner. "Signed in" comes from firebaseUser, never appUser, so a person
// whose profile is slow to load never sees the landing card flash.
export function HomeGate() {
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);
  const firebaseUser = useAuthStore((s) => s.firebaseUser);
  const loading = useAuthStore((s) => s.loading);
  const [, rerender] = useReducer((n: number) => n + 1, 0);

  const showGallery = mounted && (!!firebaseUser || hasExplored());
  const waiting = !mounted || (loading && !firebaseUser);

  useEffect(() => {
    // Only a visitor starts the 30 second clock. A member who signs out
    // later must not find it already run out.
    if (!showGallery || firebaseUser) return;
    markGalleryReached(Date.now());
    useSignInPrompt.getState().noteGalleryReached();
  }, [showGallery, firebaseUser]);

  // A session cookie can outlive the browser's Firebase sign-in. Drop it once
  // per visit, so /login does not bounce a signed-out visitor back here.
  useEffect(() => {
    if (!mounted || loading || firebaseUser || isStaleCookieCleared()) return;
    markStaleCookieCleared();
    fetch("/api/auth/logout", { method: "POST" })
      .then((res) => {
        if (!res.ok) {
          console.error(
            "[auth] could not clear a stale session cookie",
            `HTTP ${res.status}`,
          );
        }
      })
      .catch((err) => {
        console.error("[auth] could not clear a stale session cookie", err);
      });
  }, [mounted, loading, firebaseUser]);

  if (waiting && !showGallery) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="h-8 w-8 border-2 border-kelele-pink border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (showGallery) return <Directory />;

  return (
    <div className="fixed inset-0 z-40">
      <LandingBackdrop />
      <div className="absolute inset-0 overflow-y-auto">
        <div className="min-h-full flex items-center justify-center py-8">
          <LandingCard
            creatorHref="/login?view=creator"
            onFinderClick={() => {
              markExplored();
              rerender();
            }}
          />
        </div>
      </div>
    </div>
  );
}
