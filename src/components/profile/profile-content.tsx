"use client";

import { useState } from "react";
import Image from "next/image";
import { BookmarkButton } from "@/components/bookmark-button";
import { OwnerActions } from "@/components/profile/owner-actions";
import { resolveAssetUrl } from "@/lib/assets";
import { statusLabel, type PublicCreator } from "@/types/creator";
import { CoverSlideshow } from "./cover-slideshow";
import { ProfileSkillChip } from "./skill-chip";
import { LinkUpCard } from "./link-up-card";
import { ClientsCard } from "./clients-card";
import { InfoColumn } from "./info-column";
import { PortfolioGallery } from "./portfolio-gallery";

interface ProfileContentProps {
  creator: PublicCreator;
  variant?: "page" | "modal";
}

export function ProfileContent({ creator }: ProfileContentProps) {
  const pending =
    !creator.isPublic ||
    (creator.status !== "verified" && creator.status !== "verifiedEmerging");

  return (
    <div className="bg-kelele-gray-light">
      <CoverSlideshow portfolio={creator.portfolio} height={480} />

      <div className="px-6 pt-4 pb-6">
        {pending && (
          <div className="mb-4 px-4 py-3 rounded-[10px] bg-kelele-orange-glow border border-kelele-orange/30 text-[13px] text-kelele-orange">
            This profile is {statusLabel(creator.status).toLowerCase()} —
            only you and reviewers can see it until it&apos;s published.
          </div>
        )}

        <div className="flex items-start gap-4">
          <ProfilePhoto creator={creator} />
          <div className="flex-1 min-w-0 pt-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-heading font-bold text-2xl text-kelele-dark">
                {creator.name}
              </h1>
              {creator.companyName && (
                <span className="text-[15px] text-kelele-gray-mid">
                  {creator.companyName}
                </span>
              )}
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              <ProfileSkillChip
                discipline={creator.mainSkill.discipline}
                specification={creator.mainSkill.specification}
                years={creator.mainSkill.yearsOfExperience}
                isMain
              />
              {creator.sideSkills.map((s, i) => (
                <ProfileSkillChip
                  key={i}
                  discipline={s.discipline}
                  specification={s.specification}
                  years={s.yearsOfExperience}
                />
              ))}
            </div>

            {creator.bio && (
              <p className="mt-2.5 text-sm leading-[1.6] text-kelele-gray-mid">
                {creator.bio}
              </p>
            )}

            <div className="mt-3 flex items-center gap-2">
              <OwnerActions creator={creator} />
              <BookmarkButton creatorId={creator.id} />
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2 items-stretch">
          <div className="flex flex-col gap-3">
            <LinkUpCard creator={creator} />
            <ClientsCard creator={creator} />
          </div>
          <InfoColumn creator={creator} />
        </div>

        <div className="mt-6">
          <PortfolioGallery creator={creator} />
        </div>
      </div>
    </div>
  );
}

function ProfilePhoto({ creator }: { creator: PublicCreator }) {
  const [failed, setFailed] = useState(false);
  const resolved = resolveAssetUrl(creator.profilePhotoUrl);
  const initials = (
    <Image
      src="/brand/k25-spin-pos-yello.gif"
      alt={creator.name}
      width={128}
      height={128}
      className="w-32 h-32 object-cover"
      unoptimized
    />
  );
  return (
    <div className="w-32 h-32 rounded-full overflow-hidden bg-kelele-gray-light border-[3px] border-white shadow-[0_3px_10px_rgba(0,0,0,0.15)] shrink-0">
      {creator.profilePhotoUrl && resolved && !failed ? (
        <Image
          src={resolved}
          alt={creator.name}
          width={128}
          height={128}
          className="w-full h-full object-cover"
          unoptimized
          onError={() => setFailed(true)}
        />
      ) : creator.initials ? (
        <div className="w-full h-full flex items-center justify-center text-3xl font-heading font-bold text-kelele-pink">
          {creator.initials}
        </div>
      ) : (
        initials
      )}
    </div>
  );
}
