"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BackgroundCards } from "./background-cards";
import { LandingCard } from "./landing-card";
import { FinderAuthCard } from "./finder-auth-card";
import { CreatorLandingCard } from "./creator-landing-card";
import { LegalLinks } from "@/components/app-shell/legal-links";
import { TopNav } from "@/components/app-shell/top-nav";
import { Directory } from "@/components/directory/directory";

type View = "landing" | "finder" | "creator";

interface Props {
  initialView?: View;
  initialMode?: "login" | "signup";
  next?: string;
  contactEmail?: string | null;
}

export function AuthScreen({
  initialView = "landing",
  initialMode = "login",
  next = "/",
  contactEmail = null,
}: Props) {
  const [view, setView] = useState<View>(initialView);
  const [mode, setMode] = useState<"login" | "signup">(initialMode);

  return (
    <div className="relative min-h-screen overflow-hidden">
      {view === "finder" ? (
        // Sign in and sign up sit over the real gallery (Figma, 2026-11). It
        // is a picture only: inert, so nothing behind the card can be
        // clicked or reached with the keyboard. The gallery already loads for
        // guests, so it shows nothing a visitor could not see anyway.
        <div className="absolute inset-0 overflow-hidden pointer-events-none" inert aria-hidden>
          <TopNav />
          <Directory />
          <div className="absolute inset-0 bg-kelele-dark/30" />
        </div>
      ) : (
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
      )}

      <div className="relative min-h-screen flex items-center justify-center py-8">
        <AnimatePresence mode="wait">
          {view === "landing" && (
            <motion.div
              key="landing"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.35 }}
              className="w-full flex justify-center"
            >
              <LandingCard
                onFinderClick={() => setView("finder")}
                onCreatorClick={() => setView("creator")}
              />
            </motion.div>
          )}

          {view === "finder" && (
            <motion.div
              key="finder"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.35 }}
              className="w-full flex justify-center"
            >
              <FinderAuthCard
                mode={mode}
                next={next}
                onBack={() => setView("landing")}
                onToggleMode={() =>
                  setMode((m) => (m === "login" ? "signup" : "login"))
                }
              />
            </motion.div>
          )}

          {view === "creator" && (
            <motion.div
              key="creator"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.35 }}
              className="w-full flex justify-center"
            >
              <CreatorLandingCard
                contactEmail={contactEmail}
                next={next}
                onBack={() => setView("landing")}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* The landing and sign-in cards carry their own small print; the
          creator card does not, so the links stay here for it. */}
      {view === "creator" && (
        <div className="absolute inset-x-0 bottom-0 pb-4 flex items-center justify-center">
          {/* The background behind this bar is a scrolling wall of creator
              cards, and some of those cards show a plain white strip. Pale
              text sitting right on that scroll has no steady contrast, so
              the links get their own dark backing instead of relying on
              whatever card happens to be passing underneath. */}
          <div className="flex items-center gap-4 rounded-full bg-kelele-dark/75 px-4 py-1.5 text-xs text-white">
            <LegalLinks linkClassName="rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-white transition-colors" />
          </div>
        </div>
      )}
    </div>
  );
}
