"use client";

import { Loader2 } from "lucide-react";
import {
  CREATIVE_CRITERIA,
  MINIMUM_KEYS,
  MINIMUM_LABELS,
  OVERALL_CRITERIA,
  PROFESSIONAL_CRITERIA,
  RED_FLAG_KEYS,
  RED_FLAG_LABELS,
  TECHNICAL_CRITERIA,
  disciplineCriterion,
  type Criterion,
  type CreatorScore,
  type MinimumKey,
  type RedFlagKey,
} from "@/types/creator-score";
import { BAND_LABELS, MAX_JUDGEMENT, type ScoreResult } from "@/lib/review/scoring";

const SCORE_HELP = "1 very bad · 2 shows potential · 3 close call · 4 proficient · 5 excellent";

type PillarKey = "overall" | "creative" | "technical" | "professional";

export function ScorePanel({
  score,
  result,
  discipline,
  saving,
  disabled,
  readOnly = false,
  onChange,
  onSave,
}: {
  score: CreatorScore;
  result: ScoreResult;
  discipline: string;
  saving: boolean;
  // True until the stored sheet has arrived. A tick made before then would
  // be wiped the moment it does, which is silent loss of a reviewer's work,
  // so the whole sheet stays inert until it is safe to touch.
  disabled: boolean;
  // Another reviewer's sheet, shown to the admin who decides. Nothing in it
  // can be changed and it has no save button.
  readOnly?: boolean;
  onChange: (patch: Partial<CreatorScore>) => void;
  onSave: () => void;
}) {
  const extra = disciplineCriterion(discipline);

  function setScore(pillar: Exclude<PillarKey, "overall"> | "overall", key: string, value: number) {
    onChange({ [pillar]: { ...score[pillar], [key]: value } } as Partial<CreatorScore>);
  }

  function setComment(pillar: PillarKey, text: string) {
    onChange({ comments: { ...score.comments, [pillar]: text } });
  }

  return (
    // A fieldset, not a prop on every control: one disabled attribute turns
    // off every input inside it, and the browser keeps them out of the tab
    // order too.
    <fieldset
      disabled={disabled || readOnly}
      className={"flex flex-col gap-5 min-w-0 " + (readOnly ? "" : "disabled:opacity-60")}
    >
      <div>
        <SectionLabel>Minimum requirements</SectionLabel>
        <div className="mt-2 flex flex-col gap-1.5">
          {MINIMUM_KEYS.map((k: MinimumKey) => (
            <Tick
              key={k}
              label={MINIMUM_LABELS[k]}
              checked={score.minimums[k]}
              onChange={(v) => onChange({ minimums: { ...score.minimums, [k]: v } })}
            />
          ))}
        </div>
      </div>

      <div>
        <SectionLabel>Red flags</SectionLabel>
        <p className="mt-1 text-[12px] text-kelele-gray-mid">
          Tick each one you have checked and found clear.
        </p>
        <div className="mt-2 flex flex-col gap-1.5">
          {RED_FLAG_KEYS.map((k: RedFlagKey) => (
            <Tick
              key={k}
              label={RED_FLAG_LABELS[k]}
              checked={score.redFlags[k]}
              onChange={(v) => onChange({ redFlags: { ...score.redFlags, [k]: v } })}
            />
          ))}
        </div>
      </div>

      <Pillar
        title="Overall impression"
        note="A marker for close calls. It is not added to the score."
        average={result.overallAverage}
        criteria={OVERALL_CRITERIA}
        values={score.overall}
        comment={score.comments.overall}
        onScore={(k, v) => setScore("overall", k, v)}
        onComment={(t) => setComment("overall", t)}
      />

      <Pillar
        title="Creative craft"
        average={result.creative}
        criteria={CREATIVE_CRITERIA}
        values={score.creative}
        comment={score.comments.creative}
        onScore={(k, v) => setScore("creative", k, v)}
        onComment={(t) => setComment("creative", t)}
      />

      <Pillar
        title="Technical ability"
        note={
          extra
            ? `Includes one line for ${discipline}.`
            : `${discipline || "This discipline"} has no extra line of its own.`
        }
        average={result.technical}
        criteria={extra ? [...TECHNICAL_CRITERIA, extra] : TECHNICAL_CRITERIA}
        values={score.technical}
        comment={score.comments.technical}
        onScore={(k, v) => setScore("technical", k, v)}
        onComment={(t) => setComment("technical", t)}
      />

      <Pillar
        title="Professionalism"
        average={result.professional}
        criteria={PROFESSIONAL_CRITERIA}
        values={score.professional}
        comment={score.comments.professional}
        onScore={(k, v) => setScore("professional", k, v)}
        onComment={(t) => setComment("professional", t)}
      />

      <div>
        <SectionLabel>Judgement call</SectionLabel>
        <p className="mt-1 text-[12px] text-kelele-gray-mid">
          Up to {MAX_JUDGEMENT} points, for what the lines above do not capture.
        </p>
        <div className="mt-2">
          <Scale
            value={score.judgement}
            max={MAX_JUDGEMENT}
            label="Judgement call"
            onChange={(v) => onChange({ judgement: v })}
          />
        </div>
      </div>

      <Outcome result={result} />

      {!readOnly && (
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-[10px] border border-kelele-gray-border bg-white text-sm font-semibold hover:bg-kelele-gray-light disabled:opacity-50"
        >
          {saving && <Loader2 size={15} className="animate-spin" />}
          Save scores
        </button>
      )}
    </fieldset>
  );
}

function Outcome({ result }: { result: ScoreResult }) {
  const tone =
    result.band === "pass"
      ? "bg-kelele-green-glow text-kelele-green"
      : result.band === "close"
        ? "bg-kelele-orange-glow text-kelele-orange"
        : "bg-kelele-red-glow text-kelele-red";
  return (
    <div className="rounded-xl border border-kelele-gray-border bg-white p-4">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-heading font-bold text-base text-kelele-dark">
          {result.finalScore} of 18
        </span>
        <span className={`px-2.5 py-1 rounded-full text-[12px] font-semibold ${tone}`}>
          {BAND_LABELS[result.band]}
        </span>
      </div>
      <div className="mt-2 text-[12px] text-kelele-gray-mid">
        {result.creative} + {result.technical} + {result.professional} = {result.total} of 15,
        plus {result.judgement} for the judgement call. Overall impression {result.overallAverage}.
      </div>
      <div className="mt-1 text-[12px] text-kelele-gray-mid">
        10 or more passes, 8 to 10 is a close call. {result.scoredLines} lines scored.
      </div>
      {result.blockers.length > 0 && (
        <div className="mt-3 rounded-lg bg-kelele-red-glow px-3 py-2 text-[12px] text-kelele-red">
          <span className="font-semibold">Cannot be verified yet:</span>{" "}
          {result.blockers.join(", ")}.
        </div>
      )}
    </div>
  );
}

function Pillar({
  title,
  note,
  average,
  criteria,
  values,
  comment,
  onScore,
  onComment,
}: {
  title: string;
  note?: string;
  average: number;
  criteria: Criterion[];
  values: Record<string, number>;
  comment: string;
  onScore: (key: string, value: number) => void;
  onComment: (text: string) => void;
}) {
  return (
    <div className="rounded-xl border border-kelele-gray-border bg-white p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h4 className="font-heading font-bold text-[15px] text-kelele-dark">{title}</h4>
        <span className="text-[13px] font-semibold text-kelele-gray-mid">{average}</span>
      </div>
      {note && <p className="mt-0.5 text-[12px] text-kelele-gray-mid">{note}</p>}
      <div className="mt-3 flex flex-col gap-3">
        {criteria.map((c) => (
          <div key={c.key}>
            <div className="text-[13px] font-semibold text-kelele-dark">{c.label}</div>
            {c.hint && <div className="text-[12px] text-kelele-gray-mid">{c.hint}</div>}
            <div className="mt-1.5">
              <Scale
                value={values[c.key] ?? 0}
                max={5}
                label={`${title}: ${c.label}`}
                onChange={(v) => onScore(c.key, v)}
              />
            </div>
          </div>
        ))}
      </div>
      <label className="mt-3 block">
        <span className="text-[12px] font-semibold text-kelele-gray-mid">Comments</span>
        <textarea
          value={comment}
          onChange={(e) => onComment(e.target.value)}
          rows={2}
          aria-label={`${title} comments`}
          className="mt-1 w-full px-3 py-2 rounded-[10px] bg-white border border-kelele-gray-border text-sm focus:outline-none focus:border-kelele-pink focus:border-[1.5px]"
        />
      </label>
    </div>
  );
}

// 0 means the line was not scored, so it is a button of its own rather than a
// hidden default: a reviewer can put a score back to unscored.
function Scale({
  value,
  max,
  label,
  onChange,
}: {
  value: number;
  max: number;
  label: string;
  onChange: (v: number) => void;
}) {
  const options = Array.from({ length: max + 1 }, (_, i) => i);
  return (
    <div role="group" aria-label={label} className="flex items-center gap-1.5 flex-wrap">
      {options.map((n) => (
        <button
          key={n}
          type="button"
          aria-pressed={value === n}
          aria-label={`${label}: ${n === 0 ? "not scored" : n}`}
          onClick={() => onChange(n)}
          className={
            "w-8 h-8 rounded-lg border text-[13px] font-semibold transition-colors " +
            (value === n
              ? "bg-kelele-dark border-kelele-dark text-white"
              : "bg-white border-kelele-gray-border text-kelele-dark hover:bg-kelele-gray-light")
          }
        >
          {n === 0 ? "–" : n}
        </button>
      ))}
      {max === 5 && (
        <span className="ml-1 text-[11px] text-kelele-gray-mid">{SCORE_HELP}</span>
      )}
    </div>
  );
}

function Tick({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-2 text-[13px] text-kelele-dark cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 accent-kelele-pink"
      />
      <span>{label}</span>
    </label>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[11px] font-semibold uppercase tracking-widest text-kelele-gray-mid">
      {children}
    </div>
  );
}
