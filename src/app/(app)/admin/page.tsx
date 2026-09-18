"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
  TrendingUp,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useAuthStore, useCurrentUser } from "@/stores/auth";
import { useAllCreators } from "@/hooks/use-creators";
import { StatusBadge } from "@/components/status-badge";
import { InvitesPanel } from "@/components/admin/invites-panel";
import { updateCreator, togglePublic } from "@/lib/firestore/creators";
import {
  EMPTY_REVIEW,
  fetchCreatorReview,
  reviewFromCreator,
  saveCreatorReview,
  type CreatorReview,
} from "@/lib/firestore/creator-review";
import type { Creator, CreatorStatus } from "@/types/creator";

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

const VETTING_STAGES = [
  "Authenticity & Legitimacy — Real person, real work, no AI-generated content",
  "Portfolio Quality & Skill Accuracy — Work matches claimed skill level",
  "Recency — Work produced within the last 2 years",
  "Network Connection — Known in the community (bonus signal)",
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
): string {
  const feedback = notes.trim() ? notes.trim() : "[Add specific feedback here]";
  const body =
    `Hi ${name},\n\n` +
    `Thanks for applying to be listed on Kelele Collective — we're glad you want to be part of this.\n\n` +
    `After reviewing your profile, we're not able to verify you just yet. Here's why:\n\n` +
    `${feedback}\n\n` +
    `This isn't a "no" — it's a "not yet." You're welcome to reapply in 3-6 months with updated work. In the meantime, keep creating.\n\n` +
    `If you'd like feedback or mentorship, join us at our next Multimedia Meetup — details at kelelecollective.org.\n\n` +
    `Best,\nTobi / Kelele Collective`;
  return withSubject
    ? `Subject: Your Kelele Collective Application\n\n${body}`
    : body;
}

export default function AdminPage() {
  const user = useCurrentUser();
  const loading = useAuthStore((s) => s.loading);
  const router = useRouter();

  if (!loading && (!user || user.role !== "admin")) {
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

  return <AdminBody reviewerName={user.name} />;
}

function AdminBody({ reviewerName }: { reviewerName: string }) {
  const { creators, isLoading } = useAllCreators();
  const [filter, setFilter] = useState<Filter>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [notYetFeedback, setNotYetFeedback] = useState<NotYetFeedback | null>(
    null,
  );
  const [tab, setTab] = useState<"applications" | "invites">("applications");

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
          Admin Panel
        </h1>
        <p className="mt-1 text-sm text-kelele-gray-mid">
          Manage creator applications and invites
        </p>
      </header>

      <div className="mt-6 flex gap-2" role="tablist">
        {(["applications", "invites"] as const).map((t) => (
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
            {t === "applications" ? "Applications" : "Invites"}
          </button>
        ))}
      </div>

      {tab === "applications" ? (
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
        {isLoading && creators.length === 0 ? (
          <div className="py-16 flex justify-center">
            <div className="h-8 w-8 border-2 border-kelele-pink border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-kelele-gray-mid">
            No creators match this filter.
          </div>
        ) : (
          filtered.map((c, i) => (
            <div
              key={c.id}
              className={i > 0 ? "border-t border-kelele-gray-border" : ""}
            >
              <RowHeader
                creator={c}
                expanded={expandedId === c.id}
                onToggle={() =>
                  setExpandedId(expandedId === c.id ? null : c.id)
                }
              />
              {expandedId === c.id && (
                <ReviewPanel
                  creator={c}
                  reviewerName={reviewerName}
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
      ) : (
        <div className="mt-6">
          <InvitesPanel />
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
  expanded,
  onToggle,
}: {
  creator: Creator;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="w-full text-left px-4 py-3 flex items-center gap-3.5 hover:bg-kelele-gray-light/70"
    >
      <div className="w-10 h-10 rounded-full bg-kelele-pink text-white flex items-center justify-center font-heading font-bold text-[13px] shrink-0">
        {creator.initials}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-kelele-dark truncate">
          {creator.name}
        </div>
        <div className="text-[13px] text-kelele-gray-mid truncate">
          {creator.mainSkill.discipline} · {creator.location || "—"}
        </div>
      </div>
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

function ReviewPanel({
  creator,
  reviewerName,
  onDone,
  onNotYet,
}: {
  creator: Creator;
  reviewerName: string;
  onDone: () => void;
  onNotYet: (feedback: NotYetFeedback) => void;
}) {
  // Falls back to the creator document for records the migration has not moved
  // yet. After the migration runs, the subcollection always answers.
  const [review, setReview] = useState<CreatorReview>(EMPTY_REVIEW);
  const [notes, setNotes] = useState("");
  const [reviewLoad, setReviewLoad] = useState<ReviewLoadState>("loading");
  const [checks, setChecks] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Reset on every run, not just on mount: if this component instance is
      // ever reused for a different creator, a stale "ready" from the
      // previous one would let a save through before this creator's real
      // notes arrive.
      setReviewLoad("loading");
      try {
        const stored = await fetchCreatorReview(creator.id);
        const resolved = stored ?? reviewFromCreator({ ...creator });
        if (cancelled) return;
        setReview(resolved);
        setNotes(resolved.reviewNotes);
        setReviewLoad("ready");
      } catch (err) {
        if (cancelled) return;
        // Loud on purpose: silently showing an empty note box would invite a
        // reviewer to overwrite notes they simply could not see.
        // eslint-disable-next-line no-console
        console.error("failed to load review notes", err);
        toast.error("Could not load review notes for this creator");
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
    setSaving(status);
    try {
      const now = new Date().toISOString().slice(0, 10);
      const trimmedNotes = notes.trim();

      const patch: Record<string, unknown> = { status };
      if (opts.publish !== undefined) patch.isPublic = opts.publish;

      // Soft reject → reapply in 30 days; hard reject → 90 days.
      const reapplyAfter =
        status === "notYet"
          ? addDaysIso(30)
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
      // subcollection first: if the status update then fails, the notes are
      // still saved rather than lost.
      await saveCreatorReview(creator.id, nextReview);
      await updateCreator(creator.id, patch);
      setReview(nextReview);
      toast.success(`Marked ${creator.name} as ${status}`);
      if (status === "notYet") {
        onNotYet({
          name: creator.name,
          email: creator.email,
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

  function toggleCheck(i: number) {
    const next = new Set(checks);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    setChecks(next);
  }

  return (
    <div className="bg-kelele-gray-light px-5 py-6 border-t border-kelele-gray-border">
      <div className="flex items-start gap-6 flex-wrap">
        <div className="flex-1 min-w-[320px]">
          <h3 className="font-heading font-bold text-base text-kelele-dark">
            Review {creator.name}
          </h3>
          <div className="mt-1 text-[13px] text-kelele-gray-mid">
            {creator.email}
            {creator.phone && <> · {creator.phone}</>}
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

          {creator.portfolio.length > 0 && (
            <div className="mt-5">
              <div className="text-[11px] font-semibold uppercase tracking-widest text-kelele-gray-mid">
                Portfolio ({creator.portfolio.length})
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {creator.portfolio.map((p) => (
                  <span
                    key={p.id}
                    className="px-2.5 py-1 rounded-md bg-white border border-kelele-gray-border text-[12px] text-kelele-dark"
                  >
                    {p.title || "Untitled"}
                    {p.skill && (
                      <span className="text-kelele-gray-mid"> · {p.skill}</span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}

          {(creator.website ||
            creator.behance ||
            creator.instagram ||
            creator.youtube ||
            creator.linkedin) && (
            <div className="mt-4 flex flex-wrap gap-2">
              {creator.website && <LinkPill href={creator.website} label="Website" />}
              {creator.behance && <LinkPill href={creator.behance} label="Behance" />}
              {creator.instagram && (
                <LinkPill
                  href={toInstagramUrl(creator.instagram)}
                  label="Instagram"
                />
              )}
              {creator.youtube && <LinkPill href={creator.youtube} label="YouTube" />}
              {creator.linkedin && (
                <LinkPill href={creator.linkedin} label="LinkedIn" />
              )}
            </div>
          )}

          <Link
            href={`/profile/${creator.id}`}
            className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-kelele-pink hover:underline"
          >
            Open full profile <ExternalLink size={14} />
          </Link>
        </div>

        <div className="flex-1 min-w-[320px]">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-widest text-kelele-gray-mid">
              Vetting checklist
            </div>
            <div className="mt-2 flex flex-col gap-1.5">
              {VETTING_STAGES.map((stage, i) => (
                <label
                  key={i}
                  className="flex items-start gap-2 text-[13px] text-kelele-dark cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checks.has(i)}
                    onChange={() => toggleCheck(i)}
                    className="mt-0.5 accent-kelele-pink"
                  />
                  <span>{stage}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="mt-5">
            <label className="text-[11px] font-semibold uppercase tracking-widest text-kelele-gray-mid">
              Review notes
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={reviewLoad !== "ready"}
              placeholder="Notes visible to the creator after review…"
              rows={3}
              className="mt-1.5 w-full px-3 py-2.5 rounded-[10px] bg-white border border-kelele-gray-border text-sm focus:outline-none focus:border-kelele-pink focus:border-[1.5px] disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>

          {reviewLoad !== "ready" && (
            <div className={`mt-5 text-sm font-semibold ${reviewLoad === "loading" ? "text-kelele-gray-mid" : "text-kelele-red"}`}>
              {reviewLoad === "loading"
                ? "Review notes are still loading. Status changes are disabled until they arrive."
                : "Review notes could not be loaded. Status changes are disabled to prevent overwriting existing notes."}
            </div>
          )}

          <div className="mt-5 grid grid-cols-2 gap-2">
            <ActionButton
              onClick={() => setStatus("verified", { publish: true })}
              busy={saving === "verified"}
              disabled={reviewLoad !== "ready"}
              tone="green"
              icon={<Check size={15} />}
              label="Verify & publish"
            />
            <ActionButton
              onClick={() => setStatus("verifiedEmerging", { publish: true })}
              busy={saving === "verifiedEmerging"}
              disabled={reviewLoad !== "ready"}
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
        </div>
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
  const full = notYetTemplate(feedback.name, feedback.notes, true);
  const bodyOnly = notYetTemplate(feedback.name, feedback.notes, false);
  const mailto = `mailto:${feedback.email}?subject=${encodeURIComponent(
    "Your Kelele Collective Application",
  )}&body=${encodeURIComponent(bodyOnly)}`;

  async function copyTemplate() {
    try {
      await navigator.clipboard.writeText(full);
      toast.success("Template copied to clipboard");
    } catch {
      toast.error("Could not copy — select the text and copy manually");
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
