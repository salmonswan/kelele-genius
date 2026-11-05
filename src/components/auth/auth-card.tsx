"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

// The dark see-through card every sign-in screen sits in (Figma "Landing &
// Login Pages", 2026-11). One shell, so the four screens cannot drift.
export function AuthCard({
  onBack,
  children,
  width = "max-w-[560px]",
}: {
  onBack?: () => void;
  children: React.ReactNode;
  width?: string;
}) {
  return (
    <div
      className={`relative w-full ${width} mx-4 rounded-3xl px-6 md:px-12 py-10 text-white backdrop-blur-md`}
      style={{
        backgroundColor: "rgba(26, 22, 46, 0.92)",
        boxShadow: "0 40px 80px -20px rgba(0,0,0,0.45)",
      }}
    >
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="absolute left-4 top-4 w-9 h-9 rounded-full flex items-center justify-center bg-white/10 text-white hover:bg-white/20 outline-none focus-visible:ring-2 focus-visible:ring-white transition-colors"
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
    <p className="mt-8 max-w-md text-[11px] leading-relaxed text-white/55">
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

export const PINK_BUTTON =
  "inline-flex items-center justify-center rounded-full bg-kelele-pink text-white font-semibold hover:bg-kelele-pink-dark outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#1a162e] transition-colors disabled:opacity-60";

export const LINK_BUTTON =
  "text-kelele-pink font-semibold hover:underline outline-none focus-visible:ring-2 focus-visible:ring-white rounded-sm";
