"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { AuthCard, LINK_BUTTON, PINK_BUTTON } from "./auth-card";

interface Props {
  contactEmail: string | null;
  next?: string;
  onBack: () => void;
}

export function CreatorLandingCard({ contactEmail, next = "/apply", onBack }: Props) {
  const router = useRouter();
  // next carries an invite code (/apply?code=...) when the person arrived
  // from an invite email. Anywhere else, next points somewhere unrelated to
  // applying, so the button goes to a plain /apply instead.
  const applyTarget = next.startsWith("/apply") ? next : "/apply";

  return (
    <AuthCard onBack={onBack} width="max-w-[640px]">
      <Image
        src="/brand/genius-logo-url-neg.png"
        alt="Genius"
        width={1000}
        height={240}
        className="w-full max-w-[200px] h-auto object-contain"
      />

      <h1 className="mt-8 font-heading font-bold text-[26px] md:text-[32px] leading-[1.1]">
        <span className="text-kelele-pink">Show your Genius.</span>
        <br />
        Come on Board.
      </h1>

      <div className="mt-5 flex flex-col gap-2 text-[13px] text-white/85">
        <p className="font-semibold text-white">Set up your creator profile right here.</p>
        <p>Every profile is evaluated before it&apos;s published.</p>
        <p>Genius is forever free for creators.</p>
        <Link href="/about" className={`self-center font-normal ${LINK_BUTTON}`}>
          Read more about our concept.
        </Link>
      </div>

      <button
        type="button"
        onClick={() => router.push(applyTarget)}
        className={`mt-6 px-5 py-2 text-sm ${PINK_BUTTON}`}
      >
        I have an invite code
      </button>

      {/* No contact link at all while the CMS field is empty. A placeholder
          address would read as broken to the one person who needs it. */}
      <p className="mt-5 text-[13px] text-white/75">
        Invitation only for now.
        {contactEmail && (
          <>
            {" "}No Code?{" "}
            <a href={`mailto:${contactEmail}`} className={`font-normal ${LINK_BUTTON}`}>
              Reach out
            </a>
          </>
        )}
      </p>
    </AuthCard>
  );
}
