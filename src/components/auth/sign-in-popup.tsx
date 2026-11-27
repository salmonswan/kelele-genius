"use client";

import { useEffect, useState } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { useSignInPrompt } from "@/stores/sign-in-prompt";
import { useCurrentUser } from "@/stores/auth";
import { FinderAuthCard } from "./finder-auth-card";

// One sign-in popup for the whole app. The timer, the contact card, the save
// button and the top bar open it through useSignInPrompt.
// It sits above the profile window (fixed inset-0 z-50), hence z-[60].
export function SignInPopup() {
  const open = useSignInPrompt((s) => s.open);
  const close = useSignInPrompt((s) => s.close);
  const user = useCurrentUser();
  const [mode, setMode] = useState<"login" | "signup">("login");

  // Each time the popup opens it starts on the sign-in form.
  useEffect(() => {
    if (open) setMode("login");
  }, [open]);

  // Once the person is signed in the popup has done its job. The contact
  // card and the save button read the auth store, so they update in place.
  useEffect(() => {
    if (open && user) close();
  }, [open, user, close]);

  // The profile window also listens for Escape on the document. Catch the
  // key first so Escape closes only the popup and the profile stays open.
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      e.preventDefault();
      close();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, close]);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(o) => !o && close()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm" />
        <DialogPrimitive.Popup
          aria-label="Sign in"
          className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto py-6 outline-none pointer-events-none"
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
