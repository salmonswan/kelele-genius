"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { MapPin } from "lucide-react";
import { BookmarkButton } from "@/components/bookmark-button";
import type { Creator, PortfolioItem } from "@/types/creator";
import { DEFAULT_COVER_GRADIENTS, gradientCss } from "@/lib/constants";
import { resolveAssetUrl } from "@/lib/assets";

export function PeopleCard({ creator }: { creator: Creator }) {
  return (
    <Link
      href={`/profile/${creator.id}`}
      className="group block bg-white rounded-xl border border-kelele-gray-border overflow-hidden transition-all duration-200 hover:border-kelele-pink-light hover:shadow-[0_8px_24px_-8px_rgba(0,0,0,0.08)] relative"
      style={{ aspectRatio: "0.82" }}
    >
      <div className="absolute top-2 right-2 z-10 opacity-0 group-hover:opacity-100 transition-opacity">
        <BookmarkButton
          creatorId={creator.id}
          size="sm"
          onClickStopPropagation
        />
      </div>
      <div className="flex flex-col h-full">
        <div className="flex-1 flex flex-col gap-[2px]">
          <div className="flex-[3] min-h-0">
            <CoverTile item={creator.portfolio[0]} fallbackIdx={0} />
          </div>
          <div className="flex-[2] min-h-0 flex gap-[2px]">
            <div className="flex-1">
              <CoverTile item={creator.portfolio[1]} fallbackIdx={1} />
            </div>
            <div className="flex-1">
              <CoverTile item={creator.portfolio[2]} fallbackIdx={2} />
            </div>
          </div>
        </div>

        <div className="relative px-3 pt-7 pb-3">
          <div className="absolute left-1/2 -translate-x-1/2 -top-6">
            <div className="w-12 h-12 rounded-full bg-kelele-gray-light ring-[3px] ring-white shadow-[0_2px_8px_rgba(0,0,0,0.12)] overflow-hidden">
              {creator.profilePhotoUrl ? (
                <ProfileImage
                  url={creator.profilePhotoUrl}
                  initials={creator.initials}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-sm font-semibold text-kelele-gray-mid">
                  {creator.initials}
                </div>
              )}
            </div>
          </div>

          <div className="text-center">
            <div className="font-heading font-semibold text-sm truncate">
              {creator.name}
            </div>
            <div className="mt-0.5 flex items-center justify-center gap-1.5 text-[13px]">
              <span className="font-bold text-kelele-pink truncate">
                {creator.mainSkill.discipline}
              </span>
              <span className="text-kelele-gray-mid">·</span>
              <MapPin size={11} className="text-kelele-gray-mid shrink-0" />
              <span className="text-kelele-gray-mid truncate">
                {creator.location}
              </span>
            </div>

            {creator.status === "verifiedEmerging" && (
              <div className="mt-1 inline-flex items-center px-2 py-0.5 rounded-full bg-kelele-orange-glow text-[10px] font-semibold text-kelele-orange">
                Emerging
              </div>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}

function CoverTile({
  item,
  fallbackIdx,
}: {
  item?: PortfolioItem;
  fallbackIdx: number;
}) {
  const gradient =
    item && item.coverColors.length > 0
      ? gradientCss(item.coverColors)
      : gradientCss(
          DEFAULT_COVER_GRADIENTS[fallbackIdx % DEFAULT_COVER_GRADIENTS.length],
        );

  return (
    <div
      className="relative w-full h-full"
      style={{ background: gradient }}
    >
      {item?.coverImageUrl && <CoverImage url={item.coverImageUrl} />}
    </div>
  );
}

function CoverImage({ url }: { url: string }) {
  const resolved = resolveAssetUrl(url);
  if (!resolved) return null;
  return (
    <Image
      src={resolved}
      alt=""
      fill
      sizes="(max-width:640px) 50vw, 300px"
      className="object-cover"
      unoptimized
    />
  );
}

function ProfileImage({ url, initials }: { url: string; initials: string }) {
  const [failed, setFailed] = useState(false);
  const resolved = resolveAssetUrl(url);

  if (!resolved) {
    return (
      <div className="w-full h-full bg-kelele-gray-light flex items-center justify-center" />
    );
  }
  // A dead or expired photo URL falls back to the same initials markup the
  // no-photo case already renders, instead of leaving next/image's broken
  // icon on a public profile.
  if (failed) {
    return (
      <div className="w-full h-full flex items-center justify-center text-sm font-semibold text-kelele-gray-mid">
        {initials}
      </div>
    );
  }
  return (
    <Image
      src={resolved}
      alt=""
      width={48}
      height={48}
      className="w-full h-full object-cover"
      unoptimized
      onError={() => setFailed(true)}
    />
  );
}
