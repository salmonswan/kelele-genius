import { BookmarkButton } from "@/components/bookmark-button";
import { OwnerActions } from "@/components/profile/owner-actions";
import { resolveAssetUrl } from "@/lib/assets";
import { statusLabel, type PublicCreator } from "@/types/creator";
import type { CreatorContact } from "@/types/creator-contact";
import { CoverSlideshow } from "./cover-slideshow";
import { ProfileAvatar } from "./profile-avatar";
import { ProfileSkillChip } from "./skill-chip";
import { LinkUpCard } from "./link-up-card";
import { ClientsCard } from "./clients-card";
import { InfoColumn } from "./info-column";
import { PortfolioGallery } from "./portfolio-gallery";

interface ProfileContentProps {
  creator: PublicCreator;
  variant?: "page" | "modal";
  // A preview shows the profile as the public would see it, to a reviewer
  // or to the person it belongs to. It leaves out the edit and bookmark
  // buttons, which make no sense on a profile that is not live.
  preview?: boolean;
  // Replaces the line that says why the profile is not public yet.
  previewNote?: string;
  // The contact details, when the caller already holds them. Left out, the
  // contact card loads them itself for a signed-in member.
  contact?: CreatorContact | null;
}

export function ProfileContent({ creator, preview = false, previewNote, contact }: ProfileContentProps) {
  const pending =
    !creator.isPublic ||
    (creator.status !== "verified" && creator.status !== "verifiedEmerging");

  return (
    <div className="bg-kelele-gray-light">
      <CoverSlideshow portfolio={creator.portfolio} height={480} />

      <div className="px-6 pt-4 pb-6">
        {pending && (
          <div className="mb-4 px-4 py-3 rounded-[10px] bg-kelele-orange-glow border border-kelele-orange/30 text-[13px] text-kelele-orange">
            {previewNote ?? (
              <>
                This profile is {statusLabel(creator.status).toLowerCase()}.
                Only you and reviewers can see it until it&apos;s published.
              </>
            )}
          </div>
        )}

        <div className="flex items-start gap-4 sm:gap-6">
          {/* The picture overlaps the bottom of the cover, as in the design.
              Not when the "not public yet" note sits between them, which the
              picture would otherwise cover. */}
          <div className={pending ? "shrink-0" : "shrink-0 -mt-10 sm:-mt-16"}>
            <ProfileAvatar
              src={
                creator.profilePhotoUrl
                  ? resolveAssetUrl(creator.profilePhotoUrl)
                  : null
              }
              alt={creator.name}
              initials={creator.initials ?? null}
            />
          </div>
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
                specifications={creator.mainSkill.specifications}
                years={creator.mainSkill.yearsOfExperience}
                isMain
              />
              {creator.sideSkills.map((s, i) => (
                <ProfileSkillChip
                  key={i}
                  discipline={s.discipline}
                  specifications={s.specifications}
                  years={s.yearsOfExperience}
                />
              ))}
            </div>

            {creator.bio && (
              <p className="mt-2.5 text-sm leading-[1.6] text-kelele-gray-mid">
                {creator.bio}
              </p>
            )}

            {!preview && (
              <div className="mt-3 flex items-center gap-2">
                <OwnerActions creator={creator} />
                <BookmarkButton creatorId={creator.id} />
              </div>
            )}
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2 items-stretch">
          <div className="flex flex-col gap-3">
            <LinkUpCard creator={creator} contact={contact} />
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
