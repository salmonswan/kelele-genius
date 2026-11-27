"use client";

import Image from "next/image";
import Link from "next/link";
import { AuthCard, AuthSmallPrint, DISPLAY_HEADING, LINK_BUTTON, PINK_BUTTON } from "./auth-card";

interface Props {
  onFinderClick: () => void;
  // Give one of these. On the homepage the creator link is a plain address;
  // on the login screen it swaps the view.
  onCreatorClick?: () => void;
  creatorHref?: string;
}

export function LandingCard({ onFinderClick, onCreatorClick, creatorHref }: Props) {
  return (
    <AuthCard width="max-w-[911px]">
      <Image
        src="/brand/genius-logo-url-neg.png"
        alt="Genius"
        width={1000}
        height={240}
        className="w-full max-w-[371px] h-auto object-contain"
        priority
      />

      <h1 className={`mt-8 text-[30px] md:text-[48px] text-[#FF2159] ${DISPLAY_HEADING}`}>
        The Best Multimedia
        <br />
        Talent for Every Project.
      </h1>

      <p className="mt-4 text-[15px] md:text-[21px] leading-none tracking-[-0.03em] text-white/70">
        Discovering Verified Creatives in Uganda was Never That Easy.
      </p>

      <button
        type="button"
        onClick={onFinderClick}
        className={`mt-8 h-[56px] px-6 text-[18px] md:text-[21px] ${PINK_BUTTON}`}
      >
        Explore Ugandan Talent
      </button>

      <p className="mt-12 text-[16px] md:text-[18px] font-medium tracking-[-0.03em] text-white">
        Creators onboarding:{" "}
        {creatorHref ? (
          <Link href={creatorHref} className={LINK_BUTTON}>
            this way!
          </Link>
        ) : (
          <button type="button" onClick={onCreatorClick} className={LINK_BUTTON}>
            this way!
          </button>
        )}
      </p>

      <AuthSmallPrint />
    </AuthCard>
  );
}
