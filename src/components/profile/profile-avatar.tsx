"use client";

// Isolated here, not in profile-content.tsx, because the only thing that
// needs client interactivity on that page is this image's onError fallback.
// Keeping the "use client" boundary at this one primitive-props component
// keeps profile-content.tsx a Server Component, so the creator data it
// renders never gets serialized into the client RSC payload.
import { useState } from "react";
import Image from "next/image";

interface ProfileAvatarProps {
  src: string | null;
  alt: string;
  initials: string | null;
}

export function ProfileAvatar({ src, alt, initials }: ProfileAvatarProps) {
  const [failed, setFailed] = useState(false);
  const fallback = (
    <Image
      src="/brand/k25-spin-pos-yello.gif"
      alt={alt}
      width={216}
      height={216}
      className="w-full h-full object-cover"
      unoptimized
    />
  );
  return (
    // Sized from the Figma profile design: a large circle that overlaps the
    // bottom of the cover, with a thick white ring and a soft deep shadow.
    // "relative" keeps it painted above the cover's pictures when the page
    // pulls it up over the cover.
    <div className="relative size-32 sm:size-[216px] rounded-full overflow-hidden bg-kelele-gray-light border-4 sm:border-[6px] border-white shadow-[0_9px_30px_2px_rgba(0,0,0,0.25)] shrink-0">
      {src && !failed ? (
        <Image
          src={src}
          alt={alt}
          width={216}
          height={216}
          className="w-full h-full object-cover"
          unoptimized
          onError={() => setFailed(true)}
        />
      ) : initials ? (
        <div className="w-full h-full flex items-center justify-center text-3xl sm:text-6xl font-heading font-bold text-kelele-pink">
          {initials}
        </div>
      ) : (
        fallback
      )}
    </div>
  );
}
