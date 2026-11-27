"use client";

import { BackgroundCards } from "./background-cards";

// The scrolling wall of creator cards under a pink wash. Fills its parent,
// which must be positioned.
export function LandingBackdrop() {
  return (
    <>
      <BackgroundCards />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          // Figma Rectangle 58: #FF1A66 to #B3004D at 59%.
          background: "linear-gradient(180deg, #FF1A66 0%, #B3004D 100%)",
          opacity: 0.59,
        }}
      />
    </>
  );
}
