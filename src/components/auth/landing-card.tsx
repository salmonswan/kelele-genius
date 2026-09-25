"use client";

import Image from "next/image";

interface Props {
  onFinderClick: () => void;
  onCreatorClick: () => void;
}

export function LandingCard({ onFinderClick, onCreatorClick }: Props) {
  return (
    <div
      className="relative w-full max-w-[1000px] mx-6 rounded-3xl overflow-hidden"
      style={{
        backgroundColor: "rgba(26, 26, 46, 0.95)",
        boxShadow: "0 40px 80px -20px rgba(0,0,0,0.3)",
      }}
    >
      <Image
        src="/images/noise-light1.png"
        alt=""
        fill
        className="object-cover opacity-[0.05] pointer-events-none"
        aria-hidden
        priority={false}
      />

      <div className="relative px-8 md:px-[60px] py-12 flex flex-col items-center">
        <Image
          src="/brand/genius-logo-url-neg.png"
          alt="Kelele Genius"
          width={1000}
          height={240}
          className="w-full max-w-[420px] h-auto object-contain"
          priority
        />

        <h1
          className="mt-7 text-center font-heading font-bold text-2xl md:text-[32px] leading-tight text-kelele-pink"
        >
          Find Your Ugandan Genius.
        </h1>

        <h2 className="mt-1 text-center font-heading font-bold text-2xl md:text-[32px] leading-tight text-white">
          Just the right Multimedia Creative
          <br />
          for Your Project.
        </h2>

        <p className="mt-4 max-w-xl text-center text-sm leading-relaxed text-white/55">
          Discovering vetted multimedia professionals in Uganda was never that
          easy.
        </p>

        <button
          type="button"
          onClick={onFinderClick}
          className="mt-8 w-full md:w-[400px] py-4 rounded-full bg-kelele-pink text-white font-heading font-semibold text-base hover:bg-kelele-pink-dark transition-colors"
        >
          Explore Ugandan Talent
        </button>

        <div className="mt-7 flex items-center justify-center gap-8">
          <Stat value="60+" label="CREATORS" />
          <Stat value="8" label="DISCIPLINES" />
          <Stat value="100%" label="VETTED" />
        </div>

        <button
          type="button"
          onClick={onCreatorClick}
          className="mt-6 text-kelele-pink text-sm font-semibold hover:underline"
        >
          Creators this way
        </button>
      </div>
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col items-center">
      <span className="font-heading font-bold text-2xl text-white">
        {value}
      </span>
      <span className="mt-1 text-[11px] font-semibold tracking-widest text-white/60">
        {label}
      </span>
    </div>
  );
}
