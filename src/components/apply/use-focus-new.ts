"use client";

import { useEffect, useRef } from "react";

/**
 * Moves the cursor into a box that has just been added.
 *
 * Without this the cursor stays on the "Add" button, so whatever the person
 * types next goes nowhere, and a space presses the button again and adds a
 * second empty box. Call the returned function with the id of the box the
 * next render will create.
 */
export function useFocusNew(): (id: string) => void {
  const wanted = useRef<string | null>(null);

  // No dependency list on purpose: the box only exists after the render that
  // the add triggered, so this has to run after every render and then clear
  // itself.
  useEffect(() => {
    const id = wanted.current;
    if (!id) return;
    wanted.current = null;
    const el = document.getElementById(id);
    if (el instanceof HTMLElement) el.focus();
  });

  return (id: string) => {
    wanted.current = id;
  };
}
