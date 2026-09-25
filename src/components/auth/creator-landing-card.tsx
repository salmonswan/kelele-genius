"use client";

import { useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowLeft, BadgeCheck, KeyRound } from "lucide-react";
import { InviteOnlyNote } from "@/components/apply/invite-only-note";

interface Props {
  contactEmail: string | null;
  next?: string;
  onBack: () => void;
  onFinder: () => void;
}

export function CreatorLandingCard({ contactEmail, next = "/apply", onBack, onFinder }: Props) {
  const router = useRouter();
  // next carries an invite code (/apply?code=...) when the person arrived
  // from an invite email. Anywhere else, next points somewhere unrelated to
  // applying, so the button goes to a plain /apply instead.
  const applyTarget = next.startsWith("/apply") ? next : "/apply";

  return (
    <div
      className="w-full max-w-[800px] mx-6 bg-white rounded-3xl px-7 md:px-12 py-9"
      style={{ boxShadow: "0 30px 60px -20px rgba(0,0,0,0.15)" }}
    >
      <div className="flex items-center">
        <button
          type="button"
          onClick={onBack}
          className="p-2 rounded-md bg-kelele-gray-light hover:bg-kelele-gray-border transition-colors"
          aria-label="Back"
        >
          <ArrowLeft size={18} />
        </button>
        <div className="flex-1 flex justify-center">
          <Image
            src="/brand/genius-logo-url-pos.png"
            alt="Kelele Genius"
            width={500}
            height={120}
            className="h-12 w-auto object-contain"
          />
        </div>
        <div className="w-[34px]" />
      </div>

      <h1 className="mt-7 text-center font-heading font-bold text-[22px] text-kelele-dark">
        Join as a Creator
      </h1>
      <p className="mt-1.5 text-center text-[13px] text-kelele-gray-mid leading-relaxed max-w-md mx-auto">
        Share your work with people who hire.
      </p>

      <div className="mt-5 mx-auto max-w-[400px]">
        <div className="flex items-center gap-2 p-3 rounded-lg bg-kelele-pink-glow">
          <BadgeCheck size={18} className="text-kelele-pink shrink-0" />
          <span className="text-sm font-medium text-kelele-pink-dark">
            Every creator is personally vetted for quality.
          </span>
        </div>

        <button
          type="button"
          onClick={() => router.push(applyTarget)}
          className="mt-6 w-full flex items-center justify-center gap-2 py-3.5 rounded-full border border-kelele-pink text-kelele-pink hover:bg-kelele-pink-glow transition-colors font-semibold text-sm"
        >
          <KeyRound size={18} />
          I have an invite code
        </button>

        <div className="mt-4">
          <InviteOnlyNote contactEmail={contactEmail} />
        </div>

        <div className="mt-4 flex items-center justify-center gap-1 text-[13px] text-kelele-gray-mid">
          <span>Looking to hire?</span>
          <button
            type="button"
            onClick={onFinder}
            className="text-kelele-pink font-semibold hover:underline"
          >
            Sign in as Finder
          </button>
        </div>
      </div>
    </div>
  );
}
