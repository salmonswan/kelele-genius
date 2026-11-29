"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { useSignInPrompt } from "@/stores/sign-in-prompt";
import { useAuthStore } from "@/stores/auth";
import { FinderAuthCard } from "./finder-auth-card";

// One sign-in popup for the whole app. The timer, the contact card, the save
// button and the top bar open it through useSignInPrompt.
// It sits above the profile window (fixed inset-0 z-50), hence z-[60].
export function SignInPopup() {
  const open = useSignInPrompt((s) => s.open);
  const close = useSignInPrompt((s) => s.close);
  const user = useAuthStore((s) => s.firebaseUser);
  const pathname = usePathname();
  const [mode, setMode] = useState<"login" | "signup">("login");

  // Each time the popup opens it starts on the sign-in form.
  // Done during render rather than in an effect, as React recommends.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setMode("login");
  }

  // Once the person is signed in the popup has done its job. The contact
  // card and the save button read the auth store, so they update in place.
  useEffect(() => {
    if (open && user) close();
  }, [open, user, close]);

  // Moving to another page (Back, a link in the small print) closes the
  // popup, so it never sits over a page it was not opened for.
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    close();
  }, [pathname, close]);

  // The profile window also listens on the document, for Escape and for Tab
  // (its own focus trap). Catch both keys first. Escape closes only the
  // popup. Tab is left to the browser and to the popup's own focus trap, so
  // the profile's trap cannot pull focus back behind the popup.
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Tab") {
        e.stopPropagation();
        return;
      }
      if (e.key !== "Escape") return;
      e.stopPropagation();
      e.preventDefault();
      close();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, close]);

  return (
    // "trap-focus" keeps focus inside without locking page scroll. The
    // profile window locks scroll itself, and a second lock would put back
    // its "hidden" after the profile had closed, leaving the gallery stuck.
    <DialogPrimitive.Root
      open={open}
      modal="trap-focus"
      onOpenChange={(o) => !o && close()}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm" />
        <DialogPrimitive.Popup
          aria-label={mode === "login" ? "Sign in" : "Create an account"}
          className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto overscroll-contain py-6 outline-none pointer-events-none"
        >
          <div className="pointer-events-auto flex w-full max-w-[620px] flex-col items-center">
            <FinderAuthCard
              mode={mode}
              onDone={close}
              onToggleMode={() => setMode((m) => (m === "login" ? "signup" : "login"))}
            />
            <button
              type="button"
              onClick={close}
              className="mt-3 rounded-full bg-white px-6 h-[40px] text-[15px] font-medium text-kelele-dark hover:bg-white/90 outline-none focus-visible:ring-2 focus-visible:ring-kelele-pink"
            >
              Not now
            </button>
          </div>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
