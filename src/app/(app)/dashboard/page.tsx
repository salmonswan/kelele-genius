"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, Compass, Eye, Sparkles } from "lucide-react";
import { ProfilePreviewButton } from "@/components/profile/profile-preview";
import { OwnerActions } from "@/components/profile/owner-actions";
import { useAuthStore, useCurrentUser } from "@/stores/auth";
import { useCreators, useMyCreator } from "@/hooks/use-creators";
import { PeopleCard } from "@/components/directory/people-card";
import { StatusBadge } from "@/components/status-badge";
import {
  experienceToLevel,
  isPubliclyListed,
  levelLabel,
  priceLabel,
  skillLabel,
} from "@/types/creator";
import {
  fetchCreatorReview,
  type CreatorReview,
} from "@/lib/firestore/creator-review";
import { resolveAssetUrl } from "@/lib/assets";
import type { AppUser } from "@/types/user";

// "loading"/"failed" both mean `review` cannot be trusted as "no notes
// exist" yet, so the card must stay hidden (loading) or say so (failed)
// rather than rendering as if nothing was written.
type ReviewLoadState = "loading" | "ready" | "failed";

export default function DashboardPage() {
  const user = useCurrentUser();
  const loading = useAuthStore((s) => s.loading);
  const router = useRouter();

  if (!loading && (!user || user.isGuest)) {
    router.replace("/login");
    return null;
  }

  if (!user || loading) {
    return (
      <div className="mx-auto max-w-[1000px] px-6 py-16">
        <div className="h-8 w-8 border-2 border-kelele-pink border-t-transparent rounded-full animate-spin mx-auto" />
      </div>
    );
  }

  return <DashboardBody user={user} />;
}

// Which dashboard someone sees follows what they HAVE, not what they may do.
// It used to follow the role, so granting a creator the admin power replaced
// their own application and Edit profile with the finder screen. A reviewer
// with a profile is the normal case once peer reviewers arrive.
function DashboardBody({ user }: { user: AppUser }) {
  const { creator: myProfile, isLoading } = useMyCreator(user.uid);
  const kind = isLoading && !myProfile ? "" : myProfile ? "Creative" : "Finder";
  const powers = user.isAdmin ? "Admin" : user.isReviewer ? "Reviewer" : "";

  return (
    <div className="mx-auto max-w-[1000px] px-6 py-10">
      <header className="flex items-center gap-4">
        <div className="w-12 h-12 rounded-full bg-kelele-pink text-white flex items-center justify-center font-heading font-bold text-base">
          {user.initials}
        </div>
        <div>
          <h1 className="font-heading font-bold text-2xl text-kelele-dark">
            Welcome, {user.name}
          </h1>
          <p className="text-[13px] text-kelele-gray-mid">
            {[kind && `${kind} Dashboard`, powers].filter(Boolean).join(" · ")}
          </p>
        </div>
      </header>

      {isLoading && !myProfile ? (
        <div className="mt-10">
          <div className="h-6 w-40 bg-kelele-gray-light rounded animate-pulse" />
        </div>
      ) : myProfile ? (
        <CreativeDashboardBody uid={user.uid} />
      ) : (
        <FinderDashboardBody bookmarks={user.bookmarks} />
      )}
    </div>
  );
}

function CreativeDashboardBody({ uid }: { uid: string }) {
  // The owner query, not the public one: an applicant who is still pending
  // has no public record and must still see their own application here.
  const { creator: myProfile, isLoading } = useMyCreator(uid);

  const [review, setReview] = useState<CreatorReview | null>(null);
  const [reviewLoad, setReviewLoad] = useState<ReviewLoadState>("loading");

  useEffect(() => {
    if (!myProfile) return;
    let cancelled = false;
    setReviewLoad("loading");
    (async () => {
      try {
        const stored = await fetchCreatorReview(myProfile.id);
        if (cancelled) return;
        setReview(stored);
        setReviewLoad("ready");
      } catch (err) {
        if (cancelled) return;
        // Loud on purpose: a rejected applicant seeing an empty card cannot
        // tell "no feedback was written" from "we failed to fetch it".
        // eslint-disable-next-line no-console
        console.error("failed to load review notes", err);
        setReviewLoad("failed");
      }
    })();
    return () => {
      cancelled = true;
    };
    // Keyed on the id, not the creator object, so a realtime update to
    // myProfile that leaves the id unchanged does not refetch needlessly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myProfile?.id]);

  if (isLoading && !myProfile) {
    return (
      <div className="mt-10">
        <div className="h-6 w-40 bg-kelele-gray-light rounded animate-pulse" />
      </div>
    );
  }

  if (!myProfile) {
    return (
      <div className="mt-10 p-8 rounded-2xl bg-white border border-kelele-gray-border text-center">
        <Sparkles size={36} className="text-kelele-pink mx-auto" />
        <h2 className="mt-4 font-heading font-bold text-lg">
          You don&apos;t have a creator profile yet
        </h2>
        <p className="mt-1.5 text-sm text-kelele-gray-mid max-w-md mx-auto">
          Apply to join the gallery. We&apos;ll review your application and
          get in touch once your profile is ready to go live.
        </p>
        <Link
          href="/apply"
          className="mt-5 inline-flex items-center px-5 py-2.5 rounded-[10px] bg-kelele-pink text-white font-semibold text-sm hover:bg-kelele-pink-dark"
        >
          Start application
        </Link>
      </div>
    );
  }

  const level = experienceToLevel(myProfile.mainSkill.yearsOfExperience);

  return (
    <div className="mt-10 flex flex-col gap-6">
      <section className="bg-white rounded-2xl border border-kelele-gray-border p-6">
        <div className="flex items-start gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-heading font-bold text-xl text-kelele-dark">
                {myProfile.name}
              </h2>
              <StatusBadge status={myProfile.status} />
              {!myProfile.isPublic && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-kelele-gray-light text-[11px] font-semibold text-kelele-gray-mid">
                  Private
                </span>
              )}
            </div>
            <div className="mt-1 text-sm text-kelele-gray-mid">
              {skillLabel(myProfile.mainSkill.discipline, myProfile.mainSkill.specifications)}
              {" · "}
              {levelLabel(level)} · {priceLabel(myProfile.priceRange)}
            </div>
            {myProfile.bio && (
              <p className="mt-3 text-[14px] leading-relaxed text-kelele-dark/80">
                {myProfile.bio}
              </p>
            )}
          </div>
          {/* Editing opens here rather than on /profile/{id}. That page
              answers 404 until the profile is verified and public, so a
              pending applicant sent there could never reach their own
              application. */}
          <div className="flex flex-col items-end gap-2 shrink-0">
            <OwnerActions creator={myProfile} />
            {/* For a profile that is not live yet. A live one gets the
                link to its real page below. */}
            {!isPubliclyListed(myProfile) && (
              <ProfilePreviewButton
                creator={myProfile}
                label="Preview profile"
              />
            )}
            {isPubliclyListed(myProfile) && (
              <Link
                href={`/profile/${myProfile.id}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] border border-kelele-gray-border text-sm font-semibold hover:bg-kelele-gray-light"
              >
                <Eye size={14} />
                View profile
              </Link>
            )}
          </div>
        </div>

        {reviewLoad === "failed" ? (
          <div className="mt-5 p-3.5 rounded-[10px] bg-kelele-pink-glow">
            <div className="text-[11px] font-semibold uppercase tracking-widest text-kelele-pink">
              Reviewer notes
            </div>
            <p className="mt-1 text-sm text-kelele-pink-dark leading-relaxed">
              Your feedback could not be loaded. Please refresh the page to
              try again.
            </p>
          </div>
        ) : (
          reviewLoad === "ready" &&
          review?.reviewNotes && (
            <div className="mt-5 p-3.5 rounded-[10px] bg-kelele-pink-glow">
              <div className="text-[11px] font-semibold uppercase tracking-widest text-kelele-pink">
                Reviewer notes
              </div>
              <p className="mt-1 text-sm text-kelele-pink-dark leading-relaxed">
                {review.reviewNotes}
              </p>
              {review.reviewedBy && (
                <p className="mt-1.5 text-[12px] text-kelele-pink-dark/70">
                  From {review.reviewedBy}
                  {review.reviewedAt && ` · ${review.reviewedAt}`}
                </p>
              )}
            </div>
          )
        )}
      </section>

      <section>
        <h3 className="font-heading font-semibold text-lg text-kelele-dark">
          Portfolio ({myProfile.portfolio.length})
        </h3>
        {myProfile.portfolio.length === 0 ? (
          <p className="mt-2 text-sm text-kelele-gray-mid">
            No portfolio items yet. Edit your profile to add samples.
          </p>
        ) : (
          <div className="mt-3 grid gap-4 grid-cols-[repeat(auto-fill,minmax(220px,1fr))]">
            {myProfile.portfolio.map((p) => (
              <div
                key={p.id}
                className="rounded-xl overflow-hidden border border-kelele-gray-border bg-white"
              >
                <div
                  className="aspect-[4/3]"
                  style={{
                    background:
                      p.coverColors.length > 0
                        ? `linear-gradient(135deg, ${p.coverColors.join(", ")})`
                        : "linear-gradient(135deg, #667eea, #764ba2)",
                    backgroundImage: resolveAssetUrl(p.coverImageUrl)
                      ? `url(${resolveAssetUrl(p.coverImageUrl)})`
                      : undefined,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                  }}
                />
                <div className="p-3">
                  <div className="text-sm font-heading font-semibold truncate">
                    {p.title}
                  </div>
                  <div className="text-[13px] text-kelele-gray-mid truncate">
                    {p.skill}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function FinderDashboardBody({ bookmarks }: { bookmarks: string[] }) {
  const { creators, isLoading } = useCreators();
  const saved = useMemo(() => {
    const set = new Set(bookmarks);
    return creators.filter((c) => set.has(c.id));
  }, [creators, bookmarks]);

  return (
    <div className="mt-10">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h2 className="font-heading font-bold text-lg text-kelele-dark flex items-center gap-2">
            <Bookmark size={18} className="text-kelele-pink" />
            Saved creators
          </h2>
          <p className="text-[13px] text-kelele-gray-mid">
            {saved.length} creator{saved.length !== 1 && "s"} saved
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] border border-kelele-gray-border text-sm font-semibold hover:bg-kelele-gray-light"
        >
          <Compass size={14} />
          Browse gallery
        </Link>
      </div>

      {saved.length === 0 ? (
        <div className="py-16 rounded-2xl border border-kelele-gray-border bg-white text-center">
          <Bookmark
            size={40}
            className="text-kelele-gray-border mx-auto"
          />
          <p className="mt-3 text-[13px] text-kelele-gray-mid">
            {isLoading
              ? "Loading your saved creators…"
              : "No saved creators yet."}
          </p>
          {!isLoading && (
            <p className="mt-1 text-[13px] text-kelele-gray-mid">
              Bookmark creators from the gallery to see them here.
            </p>
          )}
        </div>
      ) : (
        <div className="grid gap-5 grid-cols-[repeat(auto-fill,minmax(240px,1fr))]">
          {saved.map((c) => (
            <PeopleCard key={c.id} creator={c} />
          ))}
        </div>
      )}
    </div>
  );
}
