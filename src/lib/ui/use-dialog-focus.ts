"use client";

import { useEffect, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Keyboard focus for a window opened over the page.
 *
 * When it opens, focus moves inside it, so a keyboard or screen reader user
 * is taken to it and not left on the button behind. Tab and Shift+Tab stay
 * inside while it is open, since everything behind it is covered. When it
 * closes, focus goes back to whatever opened it.
 */
export function useDialogFocus(container: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const node = container.current;
    if (!node) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const items = () =>
      [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);

    // The window itself takes focus first. Its content may still be loading,
    // and focusing the window is enough to move a screen reader into it.
    node.focus();

    function onKey(e: KeyboardEvent) {
      if (e.key !== "Tab" || !node) return;
      const list = items();
      if (list.length === 0) {
        e.preventDefault();
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === node)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      } else if (!node.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus();
    };
  }, [container]);
}
