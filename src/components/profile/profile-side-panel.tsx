"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { X } from "lucide-react";

// Wide enough for the profile beside the score sheet. Below this the panel
// would squeeze both, so the caller shows the full-screen window instead.
const WIDE = "(min-width: 1024px)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** True on a screen wide enough for the side panel. False on the server. */
export function useWideScreen(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}

// The page makes room for the panel rather than sitting under it, so the
// reviewer can still read and type in everything on the left. Only the parts
// marked data-side-room move (the page and the footer in AppShell): the top
// bar stays whole and the panel starts below it. The class is written out
// whole here so the stylesheet keeps it.
const ROOM = "lg:pr-[min(45vw,640px)]";

/**
 * The full profile docked on the right of the page, beside the review.
 *
 * Unlike the window, it covers nothing and does not hold keyboard focus:
 * the score sheet on the left stays in use while it is open. Focus moves
 * into it when it opens and goes back to the button when it closes.
 */
export function ProfileSidePanel({
  children,
  onClose,
}: {
  children: React.ReactNode;
  onClose: () => void;
}) {
  const panel = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.current?.focus();
    const room = [...document.querySelectorAll("[data-side-room]")];
    room.forEach((el) => el.classList.add(ROOM));
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") closeRef.current();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      room.forEach((el) => el.classList.remove(ROOM));
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  return (
    <aside
      ref={panel}
      aria-label="Full profile"
      tabIndex={-1}
      className="fixed top-[61px] bottom-0 right-0 z-30 w-[min(45vw,640px)] bg-kelele-gray-light border-l border-kelele-gray-border shadow-[-12px_0_40px_-16px_rgba(0,0,0,0.3)] overflow-y-auto outline-none"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close profile"
        className="sticky top-3 ml-auto mr-3 z-10 w-9 h-9 flex items-center justify-center rounded-full bg-white/90 hover:bg-white text-kelele-dark shadow-sm backdrop-blur-sm"
      >
        <X size={18} />
      </button>
      {children}
    </aside>
  );
}
