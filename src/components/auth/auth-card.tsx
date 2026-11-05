"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

// The dark see-through card every sign-in screen sits in. Values come from
// the Figma file "Kelele Genius Finder", frames "Landing & Login Pages"
// (2026-11). Those frames are drawn 2112px wide; sizes here are scaled to a
// 1440px screen (x 0.68). One shell, so the four screens cannot drift.
export function AuthCard({
  onBack,
  children,
  width,
}: {
  onBack?: () => void;
  children: React.ReactNode;
  width: string;
}) {
  return (
    <div
      className={`relative w-full ${width} mx-4 rounded-[25px] px-6 md:px-12 py-10 text-white font-heading backdrop-blur-md`}
      style={{
        backgroundColor: "rgba(12, 12, 32, 0.9)",
        boxShadow: "0 40px 80px -20px rgba(0,0,0,0.45)",
      }}
    >
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="absolute left-4 top-4 w-[37px] h-[37px] rounded-[14px] flex items-center justify-center bg-white/60 text-kelele-dark hover:bg-white/80 outline-none focus-visible:ring-2 focus-visible:ring-white transition-colors"
          aria-label="Back"
        >
          <ArrowLeft size={18} />
        </button>
      )}
      <div className="flex flex-col items-center text-center">{children}</div>
    </div>
  );
}

// The small print at the foot of the landing and sign-in cards.
export function AuthSmallPrint() {
  const link = "underline hover:text-white outline-none focus-visible:ring-2 focus-visible:ring-white rounded-sm";
  return (
    <p className="mt-8 max-w-md text-[11px] leading-snug tracking-[-0.03em] text-[#ABABAB]">
      Genius is a directory that connects creatives and potential clients.
      <br />
      By using this site you accept our{" "}
      <Link href="/terms" className={link}>
        Terms and Conditions
      </Link>{" "}
      and{" "}
      <Link href="/privacy" className={link}>
        Privacy Policy
      </Link>
      .
    </p>
  );
}

// Figma's Button-C: a pill with a pink-to-crimson fill.
export const PINK_BUTTON =
  "inline-flex items-center justify-center rounded-full bg-gradient-to-b from-[#EC085F] to-[#B3004D] text-white font-medium tracking-[-0.03em] hover:brightness-110 outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0c0c20] transition disabled:opacity-60";

export const LINK_BUTTON =
  "text-[#FF2159] hover:underline outline-none focus-visible:ring-2 focus-visible:ring-white rounded-sm";

export const DISPLAY_HEADING = "font-display font-normal leading-none tracking-[-0.02em]";
