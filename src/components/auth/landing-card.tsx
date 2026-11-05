"use client";

import Image from "next/image";
import { AuthCard, AuthSmallPrint, LINK_BUTTON, PINK_BUTTON } from "./auth-card";

interface Props {
  onFinderClick: () => void;
  onCreatorClick: () => void;
}

export function LandingCard({ onFinderClick, onCreatorClick }: Props) {
  return (
    <AuthCard width="max-w-[720px]">
      <Image
        src="/brand/genius-logo-url-neg.png"
        alt="Genius"
        width={1000}
        height={240}
        className="w-full max-w-[300px] h-auto object-contain"
        priority
      />

      <h1 className="mt-8 font-heading font-bold text-[28px] md:text-[40px] leading-[1.1] text-kelele-pink">
        The Best Multimedia
        <br />
        Talent for Every Project.
      </h1>

      <p className="mt-3 text-sm md:text-base text-white/80">
        Discovering Verified Creatives in Uganda was Never That Easy.
      </p>

      <button
        type="button"
        onClick={onFinderClick}
        className={`mt-7 px-6 py-2.5 text-base ${PINK_BUTTON}`}
      >
        Explore Ugandan Talent
      </button>

      <p className="mt-12 text-sm text-white/85">
        Creators onboarding:{" "}
        <button type="button" onClick={onCreatorClick} className={LINK_BUTTON}>
          this way!
        </button>
      </p>

      <AuthSmallPrint />
    </AuthCard>
  );
}
