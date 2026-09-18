"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BackgroundCards } from "./background-cards";
import { LandingCard } from "./landing-card";
import { FinderAuthCard } from "./finder-auth-card";
import { CreatorLandingCard } from "./creator-landing-card";
import { LegalLinks } from "@/components/app-shell/legal-links";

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
      <BackgroundCards />

      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "linear-gradient(135deg, rgba(232,84,124,0.45) 0%, rgba(214,51,132,0.55) 100%)",
        }}
      />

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
                onFinder={() => {
                  setMode("login");
                  setView("finder");
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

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
    </div>
  );
}
