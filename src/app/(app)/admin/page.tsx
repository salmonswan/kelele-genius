"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  PauseCircle,
  Send,
  TrendingUp,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useAuthStore, useCurrentUser } from "@/stores/auth";
import { useAllCreators, useReviewCreators } from "@/hooks/use-creators";
import { StatusBadge } from "@/components/status-badge";
import { InvitesPanel } from "@/components/admin/invites-panel";
import { PeoplePanel } from "@/components/admin/people-panel";
import { ApplicationDetails } from "@/components/admin/application-details";
import { ScorePanel } from "@/components/admin/score-panel";
import { fetchCreatorContact, updateCreator, togglePublic } from "@/lib/firestore/creators";
import { contactFromCreator, withContact, type CreatorContact } from "@/types/creator-contact";
import {
  EMPTY_REVIEW,
  fetchCreatorReview,
  reviewFromCreator,
  saveCreatorReview,
  type CreatorReview,
} from "@/lib/firestore/creator-review";
import {
  fetchCreatorScore,
  fetchCreatorScores,
  saveCreatorScore,
} from "@/lib/firestore/creator-scores";
import {
  MINIMUM_LABELS,
  RED_FLAG_LABELS,
  emptyScore,
  type CreatorScore,
} from "@/types/creator-score";
import { BAND_LABELS, scoreResult } from "@/lib/review/scoring";
import { skillsList } from "@/lib/constants";
import { reviewerCanOpen } from "@/lib/people/decide";
import { decisionGate } from "@/lib/review/decision";
import { resolveAssetUrl } from "@/lib/assets";
import { ProfilePreviewButton } from "@/components/profile/profile-preview";
import { toPublicCreator, type Creator, type CreatorStatus } from "@/types/creator";

type Filter =
  | "all"
  | "pending"
  | "verified"
  | "verifiedEmerging"
  | "notYet"
  | "rejected";

const FILTERS: [Filter, string][] = [
  ["all", "All"],
  ["pending", "Pending"],
  ["verified", "Verified"],
  ["verifiedEmerging", "Emerging"],
  ["notYet", "Not Yet"],
  ["rejected", "Rejected"],
];

const SCORE_LABELS = { minimums: MINIMUM_LABELS, redFlags: RED_FLAG_LABELS };

// The "What's missing" lines from the Genius Evaluation page, word for word.
const MISSING_OPTIONS = [
  "We'd need to see more work samples (minimum 3 pieces)",
  "Your samples don't clearly demonstrate the skill you claimed",
  "We'd like to see more recent work (ideally from the last 2 years)",
  "The work isn't quite at the quality level we're verifying for yet",
];

interface NotYetFeedback {
  name: string;
  email: string;
  notes: string;
}

// "loading"/"failed" both mean `review` still holds its unloaded default
// rather than whatever is actually stored, so status changes must be refused
// in both states or a save would overwrite real notes with blanks.
type ReviewLoadState = "loading" | "ready" | "failed";

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// Verbatim "Not Yet" feedback copy ported from the Flutter admin — keep wording exact.
function notYetTemplate(
  name: string,
  notes: string,
  withSubject: boolean,
  missing: string[] = [],
  wouldHelp = "",
): string {
  const picked = missing.filter((m) => m.trim());
  const missingBlock = picked.length
    ? `What's missing:\n${picked.map((m) => `- ${m}`).join("\n")}\n\n`
    : "";
  const helpBlock = wouldHelp.trim()
    ? `What would help:\n${wouldHelp
        .trim()
        .split("\n")
        .filter((l) => l.trim())
        .map((l) => `- ${l.trim().replace(/^[-•]\s*/, "")}`)
        .join("\n")}\n\n`
    : "";
  const feedback =
    notes.trim() || picked.length || wouldHelp.trim()
      ? notes.trim()
      : "[Add specific feedback here]";
  const body =
    `Hi ${name},\n\n` +
    `Thanks for applying to be listed on Kelele Collective. We're glad you want to be part of this.\n\n` +
    `After reviewing your profile, we're not able to verify you just yet. Here's why:\n\n` +
    (feedback ? `${feedback}\n\n` : "") +
    missingBlock +
    helpBlock +
    `This isn't a "no", it's a "not yet." You're welcome to reapply in 3-6 months with updated work. In the meantime, keep creating.\n\n` +
    `If you'd like feedback or mentorship, join us at our next Multimedia Meetup. Details at kelelecollective.org.\n\n` +
    `Best,\nTobi / Kelele Collective`;
  return withSubject
    ? `Subject: Your Kelele Collective Application\n\n${body}`
    : body;
}

export default function AdminPage() {
  const user = useCurrentUser();
  const loading = useAuthStore((s) => s.loading);
  const router = useRouter();

  if (!loading && (!user || !user.isReviewer)) {
    router.replace("/");
    return null;
  }

  if (!user || loading) {
    return (
      <div className="mx-auto max-w-[1200px] px-6 py-16">
        <div className="h-8 w-8 border-2 border-kelele-pink border-t-transparent rounded-full animate-spin mx-auto" />
      </div>
    );
  }

  return (
    <AdminBody
      reviewerName={user.name}
      reviewerUid={user.uid}
      isAdmin={user.isAdmin}
      reviewCategories={user.reviewCategories}
    />
  );
}

function AdminBody({
  reviewerName,
  reviewerUid,
  isAdmin,
  reviewCategories,
}: {
  reviewerName: string;
  reviewerUid: string;
  isAdmin: boolean;
  reviewCategories: string[];
}) {
  // An admin lists everything. A peer reviewer lists only their categories,
  // and the rules refuse the wider query, so only one of these may run.
  const all = useAllCreators(isAdmin);
  const mine = useReviewCreators(reviewCategories, !isAdmin);
  const { creators: allCreators, isLoading, error: listError } = isAdmin ? all : mine;
  // A peer reviewer never sees their own application here. An admin does,
  // because the list and the counts are how they run the place, but the
  // panel below refuses every action on it, and so do the rules.
  const creators = useMemo(
    () =>
      isAdmin
        ? allCreators
        : allCreators.filter((c) => c.userId !== reviewerUid),
    [allCreators, isAdmin, reviewerUid],
  );
  const [filter, setFilter] = useState<Filter>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [notYetFeedback, setNotYetFeedback] = useState<NotYetFeedback | null>(
    null,
  );
  const [tab, setTab] = useState<"applications" | "invites" | "people">("applications");

  const counts = useMemo(() => {
    const c = {
      verified: 0,
      verifiedEmerging: 0,
      pending: 0,
      notYet: 0,
      rejected: 0,
    };
    for (const x of creators) c[x.status]++;
    return c;
  }, [creators]);

  const filtered = useMemo(() => {
    if (filter === "all") return creators;
    return creators.filter((c) => c.status === filter);
  }, [creators, filter]);

  return (
    <div className="mx-auto max-w-[1200px] px-6 py-10">
      <header>
        <h1 className="font-heading font-bold text-2xl text-kelele-dark">
          {isAdmin ? "Admin Panel" : "Review Panel"}
        </h1>
        <p className="mt-1 text-sm text-kelele-gray-mid">
          {isAdmin
            ? "Manage creator applications, invites and people"
            : "Score applications and mark them ready for a decision"}
        </p>
      </header>

      {isAdmin && (
      <div className="mt-6 flex gap-2" role="tablist">
        {(["applications", "invites", "people"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={
              "px-3.5 py-1.5 rounded-full border text-[13px] font-semibold transition-colors " +
              (tab === t
                ? "bg-kelele-dark border-kelele-dark text-white"
                : "bg-white border-kelele-gray-border text-kelele-dark hover:bg-kelele-gray-light")
            }
          >
            {t === "applications" ? "Applications" : t === "invites" ? "Invites" : "People"}
          </button>
        ))}
      </div>
      )}

      {tab === "applications" || !isAdmin ? (
        <>
          <div className="mt-6 flex gap-3 overflow-x-auto">
        <StatCard
          label="Verified"
          value={counts.verified}
          fg="text-kelele-green"
          bg="bg-kelele-green-glow"
        />
        <StatCard
          label="Emerging"
          value={counts.verifiedEmerging}
          fg="text-[#00897B]"
          bg="bg-[#E0F7FA]"
        />
        <StatCard
          label="Pending"
          value={counts.pending}
          fg="text-kelele-orange"
          bg="bg-kelele-orange-glow"
        />
        <StatCard
          label="Not Yet"
          value={counts.notYet}
          fg="text-kelele-orange"
          bg="bg-kelele-orange-glow"
        />
        <StatCard
          label="Rejected"
          value={counts.rejected}
          fg="text-kelele-red"
          bg="bg-kelele-red-glow"
        />
        <StatCard
          label="Total"
          value={creators.length}
          fg="text-kelele-dark"
          bg="bg-kelele-gray-light"
        />
      </div>

      <div className="mt-7 flex flex-wrap gap-2">
        {FILTERS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={
              "px-3.5 py-1.5 rounded-full border text-[13px] font-semibold transition-colors " +
              (filter === key
                ? "bg-kelele-dark border-kelele-dark text-white"
                : "bg-white border-kelele-gray-border text-kelele-dark hover:bg-kelele-gray-light")
            }
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-5 bg-white rounded-xl border border-kelele-gray-border overflow-hidden">
        {listError ? (
          <div className="py-12 text-center text-sm text-kelele-red">
            Could not load applications. Refresh the page to try again.
          </div>
        ) : isLoading && creators.length === 0 ? (
          <div className="py-16 flex justify-center">
            <div className="h-8 w-8 border-2 border-kelele-pink border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-kelele-gray-mid">
            {!isAdmin && creators.length === 0
              ? `No applications in your categories yet: ${reviewCategories.join(", ")}.`
              : "No creators match this filter."}
          </div>
        ) : (
          filtered.map((c, i) => (
            <div
              key={c.id}
              className={i > 0 ? "border-t border-kelele-gray-border" : ""}
            >
              <RowHeader
                creator={c}
                adminsOnly={isAdmin && !reviewerCanOpen(c.primarySkill, skillsList)}
                expanded={expandedId === c.id}
                onToggle={() =>
                  setExpandedId(expandedId === c.id ? null : c.id)
                }
              />
              {expandedId === c.id && (
                <ReviewPanel
                  creator={c}
                  reviewerName={reviewerName}
                  reviewerUid={reviewerUid}
                  isAdmin={isAdmin}
                  onDone={() => setExpandedId(null)}
                  onNotYet={setNotYetFeedback}
                />
              )}
            </div>
          ))
        )}
      </div>

      {notYetFeedback && (
        <NotYetTemplate
          feedback={notYetFeedback}
          onClose={() => setNotYetFeedback(null)}
        />
      )}
        </>
      ) : tab === "invites" ? (
        <div className="mt-6">
          <InvitesPanel />
        </div>
      ) : (
        <div className="mt-6">
          <PeoplePanel currentUid={reviewerUid} />
        </div>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  fg,
  bg,
}: {
  label: string;
  value: number;
  fg: string;
  bg: string;
}) {
  return (
    <div
      className={`${bg} rounded-xl px-4 py-3 min-w-[96px] shrink-0 text-center`}
    >
      <div className={`font-heading font-bold text-2xl ${fg}`}>{value}</div>
      <div className={`text-[11px] font-semibold tracking-wider ${fg}`}>
        {label.toUpperCase()}
      </div>
    </div>
  );
}

function RowHeader({
  creator,
  adminsOnly,
  expanded,
  onToggle,
}: {
  creator: Creator;
  // True when the stored main skill is not a current category, so no
  // reviewer can open this application. Shown to admins only.
  adminsOnly: boolean;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="w-full text-left px-4 py-3 flex items-center gap-3.5 hover:bg-kelele-gray-light/70"
    >
      <RowAvatar creator={creator} />
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-kelele-dark truncate">
          {creator.name}
        </div>
        <div className="text-[13px] text-kelele-gray-mid truncate">
          {creator.mainSkill.discipline} · {creator.location || "No district"}
        </div>
      </div>
      {adminsOnly && (
        <span
          title="The main skill saved on this application is not a current category, so no reviewer can open it."
          className="px-2 py-0.5 rounded-full bg-kelele-orange-glow text-[11px] font-semibold text-kelele-orange"
        >
          Admins only
        </span>
      )}
      <StatusBadge status={creator.status} />
      {!creator.isPublic && (
        <span className="px-2 py-0.5 rounded-full bg-kelele-gray-light text-[11px] font-semibold text-kelele-gray-mid">
          Private
        </span>
      )}
      {expanded ? (
        <ChevronUp size={18} className="text-kelele-gray-mid" />
      ) : (
        <ChevronDown size={18} className="text-kelele-gray-mid" />
      )}
    </button>
  );
}

// The applicant's profile picture, the size of the row. Falls back to their
// initials when there is no picture or it fails to load, so a bad address
// never leaves a broken image on the board.
function RowAvatar({ creator }: { creator: Creator }) {
  const [failed, setFailed] = useState(false);
  const src = creator.profilePhotoUrl ? resolveAssetUrl(creator.profilePhotoUrl) : "";
  if (src && !failed) {
    return (
      <Image
        src={src}
        alt=""
        width={40}
        height={40}
        unoptimized
        onError={() => setFailed(true)}
        className="w-10 h-10 rounded-full object-cover bg-kelele-gray-light shrink-0"
      />
    );
  }
  return (
    <div className="w-10 h-10 rounded-full bg-kelele-pink text-white flex items-center justify-center font-heading font-bold text-[13px] shrink-0">
      {creator.initials}
    </div>
  );
}

function ReviewPanel({
  creator,
  reviewerName,
  reviewerUid,
  isAdmin,
  onDone,
  onNotYet,
}: {
  creator: Creator;
  reviewerName: string;
  reviewerUid: string;
  isAdmin: boolean;
  onDone: () => void;
  onNotYet: (feedback: NotYetFeedback) => void;
}) {
  // Nobody reviews their own application. Only an admin can reach this at
  // all, since a reviewer's own record is kept out of the list, and the
  // rules refuse the write either way.
  const isOwn = creator.userId === reviewerUid;
  // Falls back to the creator document for records the migration has not moved
  // yet. After the migration runs, the subcollection always answers.
  const [review, setReview] = useState<CreatorReview>(EMPTY_REVIEW);
  const [notes, setNotes] = useState("");
  const [reviewLoad, setReviewLoad] = useState<ReviewLoadState>("loading");
  // Contact details live in a private record, not on the creator document.
  // Null until it arrives. A creator not moved yet still carries them, and
  // withContact falls back to those.
  const [contact, setContact] = useState<CreatorContact | null>(null);
  const shown = withContact(creator, contact);
  const [score, setScore] = useState<CreatorScore>(() =>
    emptyScore(reviewerUid, reviewerName),
  );
  // Every sheet on this application, shown to the admin who has to decide.
  // A peer reviewer never sees anyone else's marks, and the rules refuse the
  // read as well as hiding it.
  const [otherSheets, setOtherSheets] = useState<CreatorScore[]>([]);
  const [saving, setSaving] = useState<string | null>(null);

  // True once the admin has a sheet of their own: one was stored, or they
  // started filling one in. An admin who only decides never writes one.
  const [ownSheetUsed, setOwnSheetUsed] = useState(false);

  const result = scoreResult(score, SCORE_LABELS);
  // A reviewer scores, an admin decides. Verify needs one review marked
  // ready with nothing blocking, from any reviewer. The admin's own sheet
  // counts if they wrote one, but they do not have to.
  const gate = decisionGate([...otherSheets, score], SCORE_LABELS);
  const canVerify = gate.canVerify;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Reset on every run, not just on mount: if this component instance is
      // ever reused for a different creator, a stale "ready" from the
      // previous one would let a save through before this creator's real
      // notes arrive.
      setReviewLoad("loading");
      try {
        // The score sheet loads in the same breath as the notes, and its
        // failure is the same kind of failure: saving on top of scores that
        // did not arrive would wipe them.
        const [stored, storedScore, sheets, storedContact] = await Promise.all([
          fetchCreatorReview(creator.id),
          fetchCreatorScore(creator.id, reviewerUid),
          // Only an admin may read the whole collection, so only an admin
          // asks for it. A reviewer's request would be refused outright.
          isAdmin ? fetchCreatorScores(creator.id) : Promise.resolve([]),
          fetchCreatorContact(creator.id),
        ]);
        const resolved = stored ?? reviewFromCreator({ ...creator });
        if (cancelled) return;
        setReview(resolved);
        setContact(storedContact);
        setNotes(resolved.reviewNotes);
        setScore(
          storedScore
            ? { ...storedScore, reviewerUid, reviewerName }
            : emptyScore(reviewerUid, reviewerName),
        );
        setOwnSheetUsed(storedScore !== null);
        setOtherSheets(sheets.filter((s) => s.reviewerUid !== reviewerUid));
        setReviewLoad("ready");
      } catch (err) {
        if (cancelled) return;
        // Loud on purpose: silently showing an empty note box would invite a
        // reviewer to overwrite notes they simply could not see.
        // eslint-disable-next-line no-console
        console.error("failed to load review notes", err);
        toast.error("Could not load the review notes and scores for this creator");
        setReviewLoad("failed");
      }
    })();
    return () => {
      cancelled = true;
    };
    // Keyed on the id, not the creator object: mapSnapshot rebuilds `creator`
    // on every realtime update (including the one this panel's own status
    // write causes), and an object-identity dependency would refire this,
    // wiping out notes the admin is mid-typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [creator.id]);

  async function setStatus(status: CreatorStatus, opts: { publish?: boolean } = {}) {
    if (!isAdmin || isOwn) {
      // Says why at the point of the attempt rather than going quiet: the
      // buttons are already hidden, so anything reaching here is a stale
      // click or a keyboard path, and the rules refuse it too.
      toast.error(
        isOwn
          ? "This is your own application. Someone else has to decide it."
          : "Only an admin can decide an application.",
      );
      return;
    }
    if (reviewLoad === "loading") {
      // Refuse rather than no-op silently: notes have not arrived yet, so
      // `review`/`notes` still hold their empty defaults, and saving now
      // would overwrite whatever is actually stored with those defaults.
      toast.error(
        "Review notes are still loading. Wait a moment, then try again.",
      );
      return;
    }
    if (reviewLoad === "failed") {
      // The load effect already surfaced why (toast + console.error); a
      // second toast here would just repeat it, so refuse without one.
      return;
    }
    // The minimums and a clear set of red flags are a condition of passing in
    // the evaluation spec, so verifying past them is refused here as well as
    // greyed out on the button, which a keyboard or a stale click can reach.
    if ((status === "verified" || status === "verifiedEmerging") && !canVerify) {
      toast.error(`Cannot verify yet. ${gate.reasons.join(". ")}.`);
      return;
    }
    setSaving(status);
    try {
      const now = new Date().toISOString().slice(0, 10);
      const trimmedNotes = notes.trim();

      const patch: Record<string, unknown> = { status };
      if (opts.publish !== undefined) patch.isPublic = opts.publish;

      // "Not Yet" invites a reapplication in 3 to 6 months, so the earliest
      // date matches the letter rather than undercutting it. A hard reject
      // waits the same 90 days it always has.
      const reapplyAfter =
        status === "notYet"
          ? addDaysIso(90)
          : status === "rejected"
            ? addDaysIso(90)
            : review.reapplyAfter;

      const nextReview: CreatorReview = {
        reviewNotes: trimmedNotes,
        reviewedBy: reviewerName,
        reviewedAt: now,
        reapplyAfter,
      };

      // The creator document carries no reviewer fields any more. Write the
      // subcollections first: if the status update then fails, the notes and
      // the scores are still saved rather than lost.
      await saveCreatorReview(creator.id, nextReview);
      // Only when the admin has a sheet. Saving an untouched one would add
      // an empty review under the admin's name to every decision.
      if (ownSheetUsed) await saveCreatorScore(creator.id, score);
      await updateCreator(creator.id, patch);
      setReview(nextReview);
      toast.success(`Marked ${creator.name} as ${status}`);
      if (status === "notYet") {
        onNotYet({
          name: creator.name,
          email: shown.email,
          notes: trimmedNotes,
        });
      }
      onDone();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Update failed";
      toast.error(`Update failed: ${msg}`);
    } finally {
      setSaving(null);
    }
  }

  async function toggleVisibility() {
    if (!isAdmin || isOwn) {
      toast.error(
        isOwn
          ? "This is your own profile. Someone else has to publish it."
          : "Only an admin can publish a profile.",
      );
      return;
    }
    setSaving("publish");
    try {
      await togglePublic(creator.id, !creator.isPublic);
      toast.success(creator.isPublic ? "Profile made private" : "Profile published");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Update failed";
      toast.error(`Update failed: ${msg}`);
    } finally {
      setSaving(null);
    }
  }

  // One save path for both buttons. `ready` left out means "save as it is",
  // so saving a sheet that was already handed over does not quietly take it
  // back.
  async function saveScores(ready?: boolean) {
    if (isOwn) {
      toast.error("This is your own application. Someone else has to score it.");
      return;
    }
    if (reviewLoad !== "ready") {
      toast.error("The score sheet is still loading. Wait a moment, then try again.");
      return;
    }
    const next: CreatorScore =
      ready === undefined
        ? score
        : {
            ...score,
            ready,
            readyAt: ready ? new Date().toISOString().slice(0, 10) : "",
          };
    setSaving(ready === undefined ? "scores" : "ready");
    try {
      await saveCreatorScore(creator.id, next);
      setScore(next);
      setOwnSheetUsed(true);
      toast.success(
        ready === undefined
          ? "Scores saved"
          : ready
            ? "Marked ready for a decision"
            : "Taken back off the decision list",
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Save failed";
      toast.error(`Could not save the scores: ${msg}`);
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="bg-kelele-gray-light px-5 py-6 border-t border-kelele-gray-border">
      <div className="flex items-start gap-6 flex-wrap">
        <div className="flex-1 min-w-[320px]">
          <h3 className="font-heading font-bold text-base text-kelele-dark">
            Review {creator.name}
          </h3>
          <div className="mt-1 text-[13px] text-kelele-gray-mid">
            {shown.email}
            {shown.phone && <> · {shown.phone}</>}
            {creator.companyName && <> · {creator.companyName}</>}
          </div>
          {review.reapplyAfter && (
            <div className="mt-1 text-[13px] font-semibold text-kelele-orange">
              Reapply after: {review.reapplyAfter}
            </div>
          )}

          <p className="mt-4 text-[14px] leading-relaxed text-kelele-dark/85">
            {creator.bio || (
              <span className="text-kelele-gray-mid italic">
                No bio provided.
              </span>
            )}
          </p>

          <ApplicationDetails creator={creator} />

          {(shown.website ||
            shown.behance ||
            shown.instagram ||
            shown.youtube ||
            shown.linkedin) && (
            <div className="mt-4 flex flex-wrap gap-2">
              {shown.website && <LinkPill href={shown.website} label="Website" />}
              {shown.behance && <LinkPill href={shown.behance} label="Behance" />}
              {shown.instagram && (
                <LinkPill
                  href={toInstagramUrl(shown.instagram)}
                  label="Instagram"
                />
              )}
              {shown.youtube && <LinkPill href={shown.youtube} label="YouTube" />}
              {shown.linkedin && (
                <LinkPill href={shown.linkedin} label="LinkedIn" />
              )}
            </div>
          )}

          {/* Not a link to /profile/{id}: that page answers 404 until the
              profile is verified and public, which is every application a
              reviewer is looking at. */}
          <div className="mt-5">
            <ProfilePreviewButton
              creator={toPublicCreator(creator)}
              contact={contactFromCreator(shown)}
              label="View full profile"
              note="This is how the profile will look once it is published. Only reviewers and the applicant can see it now."
            />
          </div>
        </div>

        <div className="flex-1 min-w-[320px]">
          {isOwn ? (
            <div className="rounded-xl border border-kelele-gray-border bg-white p-4 text-sm text-kelele-dark">
              <p className="font-semibold">This is your own application.</p>
              <p className="mt-1 text-kelele-gray-mid">
                Nobody scores or decides their own. Another admin has to take
                this one.
              </p>
            </div>
          ) : (
            <>
          {isAdmin && reviewLoad === "ready" && (
            <OtherSheets
              sheets={otherSheets}
              discipline={creator.mainSkill.discipline}
            />
          )}

          {/* An admin decides from the reviewers' sheets above, so their own
              sheet is folded away until they want one. A peer reviewer's
              sheet is the whole job, so it is always open. */}
          {isAdmin ? (
            <details
              className="mt-5 rounded-xl border border-kelele-gray-border bg-white p-4"
              open={ownSheetUsed}
              onToggle={(e) => {
                if (e.currentTarget.open) setOwnSheetUsed(true);
              }}
            >
              <summary className="cursor-pointer text-sm font-semibold text-kelele-dark">
                {score.ready ? "My own score (marked ready)" : "Add my own score"}
              </summary>
              <p className="mt-2 text-[13px] text-kelele-gray-mid">
                Optional. You can decide from the reviewers&apos; sheets alone.
              </p>
              <div className="mt-4">
                <ScorePanel
                  score={score}
                  result={result}
                  discipline={creator.mainSkill.discipline}
                  saving={saving === "scores"}
                  disabled={reviewLoad !== "ready"}
                  onChange={(patch) => {
                    setOwnSheetUsed(true);
                    setScore((prev) => ({ ...prev, ...patch }));
                  }}
                  onSave={() => saveScores()}
                />
                <ReadyButton
                  ready={score.ready}
                  readyAt={score.readyAt}
                  busy={saving === "ready"}
                  disabled={reviewLoad !== "ready" || saving !== null}
                  onClick={() => saveScores(!score.ready)}
                />
              </div>
            </details>
          ) : (
            <>
              <ScorePanel
                score={score}
                result={result}
                discipline={creator.mainSkill.discipline}
                saving={saving === "scores"}
                disabled={reviewLoad !== "ready"}
                onChange={(patch) => {
                    setOwnSheetUsed(true);
                    setScore((prev) => ({ ...prev, ...patch }));
                  }}
                onSave={() => saveScores()}
              />
              <ReadyButton
                ready={score.ready}
                readyAt={score.readyAt}
                busy={saving === "ready"}
                disabled={reviewLoad !== "ready" || saving !== null}
                onClick={() => saveScores(!score.ready)}
              />
            </>
          )}

          {isAdmin && (
          <div className="mt-5">
            <label className="text-[11px] font-semibold uppercase tracking-widest text-kelele-gray-mid">
              Review notes
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={reviewLoad !== "ready"}
              placeholder="Notes visible to the creator after review…"
              aria-label="Review notes"
              rows={3}
              className="mt-1.5 w-full px-3 py-2.5 rounded-[10px] bg-white border border-kelele-gray-border text-sm focus:outline-none focus:border-kelele-pink focus:border-[1.5px] disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>
          )}

          {reviewLoad !== "ready" && (
            <div className={`mt-5 text-sm font-semibold ${reviewLoad === "loading" ? "text-kelele-gray-mid" : "text-kelele-red"}`}>
              {reviewLoad === "loading"
                ? "The score sheet and notes are still loading. Nothing can be changed until they arrive."
                : "The score sheet and notes could not be loaded. Nothing can be changed, so that what is already stored is not overwritten."}
            </div>
          )}

          {isAdmin && reviewLoad === "ready" && !canVerify && (
            <div className="mt-5 text-sm font-semibold text-kelele-red">
              Verify and Emerging are off. {gate.reasons.join(". ")}.
            </div>
          )}

          {isAdmin ? (
          <>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <ActionButton
              onClick={() => setStatus("verified", { publish: true })}
              busy={saving === "verified"}
              disabled={reviewLoad !== "ready" || !canVerify}
              tone="green"
              icon={<Check size={15} />}
              label="Verify & publish"
            />
            <ActionButton
              onClick={() => setStatus("verifiedEmerging", { publish: true })}
              busy={saving === "verifiedEmerging"}
              disabled={reviewLoad !== "ready" || !canVerify}
              tone="teal"
              icon={<TrendingUp size={15} />}
              label="Emerging & publish"
            />
            <ActionButton
              onClick={() => setStatus("notYet", { publish: false })}
              busy={saving === "notYet"}
              disabled={reviewLoad !== "ready"}
              tone="orange"
              icon={<PauseCircle size={15} />}
              label="Not Yet"
            />
            <ActionButton
              onClick={() => setStatus("rejected", { publish: false })}
              busy={saving === "rejected"}
              disabled={reviewLoad !== "ready"}
              tone="red"
              icon={<XCircle size={15} />}
              label="Reject"
            />
          </div>

          <button
            type="button"
            onClick={toggleVisibility}
            disabled={saving !== null}
            className="mt-3 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-[10px] border border-kelele-gray-border text-sm font-semibold hover:bg-white disabled:opacity-50"
          >
            {saving === "publish" ? (
              <Loader2 size={16} className="animate-spin" />
            ) : creator.isPublic ? (
              <EyeOff size={15} />
            ) : (
              <Eye size={15} />
            )}
            {creator.isPublic ? "Make private" : "Make public"}
          </button>
          </>
          ) : (
            <p className="mt-5 text-[13px] text-kelele-gray-mid">
              An admin verifies, turns down and publishes. Your part is the
              score sheet above.
            </p>
          )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// A reviewer's whole say in the decision: the sheet is finished, and the
// application is now waiting on an admin.
function ReadyButton({
  ready,
  readyAt,
  busy,
  disabled,
  onClick,
}: {
  ready: boolean;
  readyAt: string;
  busy: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={
          "w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-[10px] text-sm font-semibold disabled:opacity-50 " +
          (ready
            ? "bg-kelele-green-glow text-kelele-green border border-kelele-green/30 hover:bg-white"
            : "bg-kelele-dark text-white hover:opacity-90")
        }
      >
        {busy ? (
          <Loader2 size={15} className="animate-spin" />
        ) : ready ? (
          <Check size={15} />
        ) : (
          <Send size={15} />
        )}
        {ready ? "Ready for a decision" : "Mark ready for a decision"}
      </button>
      <p className="mt-1.5 text-[12px] text-kelele-gray-mid">
        {ready
          ? `Handed over${readyAt ? ` on ${readyAt}` : ""}. Press again to take it back.`
          : "Hands this sheet to the admins. You can still change it afterwards."}
      </p>
    </div>
  );
}

// What the admin needs before deciding: whose sheets are in, which are
// finished, and what each one says.
function OtherSheets({
  sheets,
  discipline,
}: {
  sheets: CreatorScore[];
  discipline: string;
}) {
  // Said out loud rather than left blank: an admin opening an application
  // nobody has scored yet should not wonder whether the reviews failed to
  // load.
  if (sheets.length === 0) {
    return (
      <div className="rounded-xl border border-kelele-gray-border bg-white p-4 text-sm text-kelele-gray-mid">
        <div className="text-[11px] font-semibold uppercase tracking-widest">
          Reviews
        </div>
        <p className="mt-2">No reviewer has scored this application yet.</p>
      </div>
    );
  }
  const readyCount = sheets.filter((s) => s.ready).length;
  return (
    <div className="rounded-xl border border-kelele-gray-border bg-white p-4">
      <div className="text-[11px] font-semibold uppercase tracking-widest text-kelele-gray-mid">
        Reviews ({readyCount} of {sheets.length} ready)
      </div>
      <div className="mt-3 flex flex-col gap-3">
        {sheets.map((s) => {
          const r = scoreResult(s, SCORE_LABELS);
          const comments = Object.values(s.comments).filter((c) => c.trim());
          return (
            <div
              key={s.reviewerUid}
              className="border-t border-kelele-gray-border pt-3 first:border-t-0 first:pt-0"
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-semibold text-kelele-dark">
                  {s.reviewerName || "A reviewer"}
                </span>
                <span className="text-sm font-semibold text-kelele-dark">
                  {r.finalScore} of 18
                </span>
              </div>
              <div className="mt-0.5 text-[12px] text-kelele-gray-mid">
                {BAND_LABELS[r.band]} · {r.scoredLines} lines scored ·{" "}
                {s.ready
                  ? `ready${s.readyAt ? ` on ${s.readyAt}` : ""}`
                  : "still working"}
              </div>
              {r.blockers.length > 0 && (
                <div className="mt-1 text-[12px] text-kelele-red">
                  Held up by: {r.blockers.join(", ")}.
                </div>
              )}
              {comments.map((c, i) => (
                <p key={i} className="mt-1.5 text-[13px] text-kelele-dark/85">
                  {c}
                </p>
              ))}
              <details className="mt-2">
                <summary className="cursor-pointer text-[13px] font-semibold text-kelele-pink">
                  Show the full sheet
                </summary>
                <div className="mt-3">
                  <ScorePanel
                    score={s}
                    result={r}
                    discipline={discipline}
                    saving={false}
                    disabled={false}
                    readOnly
                    onChange={() => {}}
                    onSave={() => {}}
                  />
                </div>
              </details>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ActionButton({
  onClick,
  busy,
  disabled,
  tone,
  icon,
  label,
}: {
  onClick: () => void;
  busy: boolean;
  disabled?: boolean;
  tone: "green" | "teal" | "orange" | "red";
  icon: React.ReactNode;
  label: string;
}) {
  const toneClasses = {
    green: "bg-kelele-green hover:opacity-90",
    teal: "bg-[#00897B] hover:opacity-90",
    orange: "bg-kelele-orange hover:opacity-90",
    red: "bg-kelele-red hover:opacity-90",
  }[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy || disabled}
      className={`${toneClasses} inline-flex items-center justify-center gap-1.5 py-2.5 rounded-[10px] text-white text-[13px] font-semibold disabled:opacity-60`}
    >
      {busy ? <Loader2 size={15} className="animate-spin" /> : icon}
      {label}
    </button>
  );
}

function LinkPill({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-kelele-gray-border text-[12px] text-kelele-dark hover:bg-kelele-gray-light"
    >
      {label}
      <ExternalLink size={11} />
    </a>
  );
}

function NotYetTemplate({
  feedback,
  onClose,
}: {
  feedback: NotYetFeedback;
  onClose: () => void;
}) {
  const [missing, setMissing] = useState<string[]>([]);
  const [wouldHelp, setWouldHelp] = useState("");
  const full = notYetTemplate(feedback.name, feedback.notes, true, missing, wouldHelp);
  const bodyOnly = notYetTemplate(feedback.name, feedback.notes, false, missing, wouldHelp);
  const mailto = `mailto:${feedback.email}?subject=${encodeURIComponent(
    "Your Kelele Collective Application",
  )}&body=${encodeURIComponent(bodyOnly)}`;

  function toggleMissing(line: string) {
    setMissing((prev) =>
      prev.includes(line) ? prev.filter((x) => x !== line) : [...prev, line],
    );
  }

  async function copyTemplate() {
    try {
      await navigator.clipboard.writeText(full);
      toast.success("Template copied to clipboard");
    } catch {
      toast.error("Could not copy. Select the text and copy it by hand.");
    }
  }

  return (
    <div className="mt-5 rounded-xl border border-kelele-orange/30 bg-kelele-orange-glow p-5">
      <div className="flex items-center gap-2">
        <Mail size={18} className="text-kelele-orange" />
        <h3 className="font-heading font-bold text-base text-kelele-orange">
          &ldquo;Not Yet&rdquo; feedback ready
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss feedback template"
          className="ml-auto text-kelele-gray-mid hover:text-kelele-dark"
        >
          <X size={18} />
        </button>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-widest text-kelele-orange">
            What&rsquo;s missing
          </div>
          <div className="mt-2 flex flex-col gap-1.5">
            {MISSING_OPTIONS.map((line) => (
              <label
                key={line}
                className="flex items-start gap-2 text-[13px] text-kelele-dark cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={missing.includes(line)}
                  onChange={() => toggleMissing(line)}
                  className="mt-0.5 accent-kelele-pink"
                />
                <span>{line}</span>
              </label>
            ))}
          </div>
        </div>
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-widest text-kelele-orange">
            What would help
          </label>
          <textarea
            value={wouldHelp}
            onChange={(e) => setWouldHelp(e.target.value)}
            aria-label="What would help"
            rows={4}
            placeholder={
              "One suggestion per line, for example:\nStronger motion graphics with more complex animation"
            }
            className="mt-2 w-full px-3 py-2.5 rounded-[10px] bg-white border border-kelele-gray-border text-sm focus:outline-none focus:border-kelele-pink focus:border-[1.5px]"
          />
        </div>
      </div>

      <div className="mt-3 w-full rounded-lg bg-white p-4 text-[13px] leading-relaxed text-kelele-dark whitespace-pre-wrap select-text">
        {full}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={copyTemplate}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] border border-kelele-gray-border bg-white text-sm font-semibold hover:bg-kelele-gray-light"
        >
          <Copy size={15} /> Copy template
        </button>
        <a
          href={mailto}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] border border-kelele-gray-border bg-white text-sm font-semibold hover:bg-kelele-gray-light"
        >
          <Mail size={15} /> Open in email
        </a>
      </div>
    </div>
  );
}

function toInstagramUrl(handle: string) {
  if (!handle) return "";
  if (handle.startsWith("http")) return handle;
  return `https://instagram.com/${handle.replace(/^@/, "")}`;
}
