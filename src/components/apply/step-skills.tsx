"use client";

import { Lightbulb, X } from "lucide-react";
import {
  MAX_SIDE_SKILLS,
  type ApplyForm,
  type SideSkillEntry,
} from "@/lib/apply/schema";
import {
  disciplineSpecifications,
  MAX_SPECIFICATIONS,
  skillsList,
} from "@/lib/constants";
import { EXPERIENCE_BANDS, experienceBand } from "@/types/creator";
import {
  FieldError,
  FieldLabel,
  FormCard,
  inputClass,
  SelectField,
} from "./form-primitives";

const ROW_TITLES = ["First skill", "Second skill", "Third skill", "Fourth skill"];

const emptyRow = (): SideSkillEntry => ({
  discipline: null,
  specifications: [],
  years: 0,
});

// The main skill is row 0 and lives in the mainDiscipline fields. Rows 1 and
// up are sideSkills. Field ids match the keys stepProblems uses, so a
// missing field can be scrolled to and marked.
function rowIds(index: number) {
  return index === 0
    ? { discipline: "mainDiscipline", years: "mainYears" }
    : { discipline: `side-${index - 1}-discipline`, years: `side-${index - 1}-years` };
}

export function StepSkills({
  form,
  set,
  errors = {},
  contactEmail = null,
}: {
  form: ApplyForm;
  set: (patch: Partial<ApplyForm>) => void;
  errors?: Record<string, string>;
  contactEmail?: string | null;
}) {
  // Three rows, or more if a profile saved before the limit has more, so
  // nothing it holds is hidden and silently dropped on save.
  const rowCount = Math.max(1 + MAX_SIDE_SKILLS, 1 + form.sideSkills.length);
  const rows: SideSkillEntry[] = [
    {
      discipline: form.mainDiscipline,
      specifications: form.mainSpecifications,
      years: form.mainYears,
    },
    ...Array.from({ length: rowCount - 1 }, (_, i) => form.sideSkills[i] ?? emptyRow()),
  ];

  function update(index: number, patch: Partial<SideSkillEntry>) {
    if (index === 0) {
      const next = { ...rows[0], ...patch };
      set({
        mainDiscipline: next.discipline,
        mainSpecifications: next.specifications,
        mainYears: next.years,
      });
      return;
    }
    const side = [...form.sideSkills];
    while (side.length < index) side.push(emptyRow());
    side[index - 1] = { ...(side[index - 1] ?? emptyRow()), ...patch };
    // Untouched rows at the end are not kept, so the saved list only
    // holds skills someone actually started.
    while (side.length > 0) {
      const last = side[side.length - 1];
      if (last.discipline || last.specifications.length || last.years) break;
      side.pop();
    }
    set({ sideSkills: side });
  }

  return (
    <FormCard
      title="Your Skills"
      subtitle="You can display up to three skills. The first is shown as your main skill."
    >
      {rows.map((row, i) => (
        <SkillRow
          key={i}
          index={i}
          row={row}
          taken={rows.filter((_, j) => j !== i).map((r) => r.discipline)}
          errors={errors}
          onChange={(patch) => update(i, patch)}
        />
      ))}

      <div className="flex items-start gap-2.5 p-3.5 rounded-[10px] bg-kelele-orange-glow border border-kelele-orange/30 text-[13px] text-kelele-orange leading-relaxed">
        <Lightbulb size={18} className="shrink-0 mt-0.5" />
        <span>Remember: Less is more - Position yourself clearly!</span>
      </div>

      {/* Asked for in the March feedback. The contact address comes from the
          CMS and can be empty, so the fallback points at the Comments box on
          Review, which reviewers read anyway. */}
      <p className="text-[13px] text-kelele-gray-mid">
        Is your discipline missing?{" "}
        {contactEmail ? (
          <>
            Pick the closest one and{" "}
            <a
              href={`mailto:${contactEmail}?subject=${encodeURIComponent("Missing discipline")}`}
              className="font-semibold text-kelele-pink underline"
            >
              write to us
            </a>
            .
          </>
        ) : (
          <>Pick the closest one and tell us in the Comments box on the Review step.</>
        )}
      </p>
    </FormCard>
  );
}

function SkillRow({
  index,
  row,
  taken,
  errors,
  onChange,
}: {
  index: number;
  row: SideSkillEntry;
  taken: (string | null)[];
  errors: Record<string, string>;
  onChange: (patch: Partial<SideSkillEntry>) => void;
}) {
  const ids = rowIds(index);
  const isMain = index === 0;
  const specs = row.discipline ? (disciplineSpecifications[row.discipline] ?? []) : [];
  const disciplines = skillsList.filter((d) => d === row.discipline || !taken.includes(d));
  const unpicked = specs.filter((s) => !row.specifications.includes(s));
  const canAddSpec = row.specifications.length < MAX_SPECIFICATIONS && unpicked.length > 0;
  const yearsError = errors[ids.years];
  const hasAnything = !!(row.discipline || row.specifications.length || row.years);

  return (
    <div className="p-4 rounded-xl border border-kelele-gray-border bg-white flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold text-kelele-dark">
          {ROW_TITLES[index]}
          <span className="text-kelele-gray-mid font-normal">
            {isMain ? " (main)" : " (optional)"}
          </span>
        </span>
        <div className="flex-1" />
        {!isMain && hasAnything && (
          <button
            type="button"
            onClick={() => onChange(emptyRow())}
            className="inline-flex items-center gap-1 text-[13px] font-semibold text-kelele-gray-mid hover:text-kelele-dark"
          >
            <X size={14} /> Clear
          </button>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-[3fr_2fr]">
        <SelectField
          id={`apply-${ids.discipline}`}
          error={errors[ids.discipline]}
          label="Discipline"
          required={isMain}
          value={row.discipline ?? ""}
          onChange={(v) =>
            // A new discipline has its own specialisations, so the old
            // picks no longer apply.
            onChange({ discipline: v || null, specifications: [] })
          }
          placeholder="Choose a discipline"
          options={disciplines}
        />

        <div className="flex flex-col gap-1.5">
          <FieldLabel required={isMain} htmlFor={`apply-${ids.years}`}>
            Years of experience
          </FieldLabel>
          <select
            id={`apply-${ids.years}`}
            // A number saved before these choices shows as the choice it
            // falls in, and is only replaced if a new choice is made.
            value={row.years > 0 ? String(experienceBand(row.years).years) : ""}
            onChange={(e) => onChange({ years: Number(e.target.value) || 0 })}
            aria-invalid={yearsError ? true : undefined}
            aria-describedby={yearsError ? `apply-${ids.years}-error` : undefined}
            className={
              inputClass(yearsError) +
              (row.years > 0 ? " text-kelele-dark" : " text-kelele-gray-mid")
            }
          >
            <option value="">Choose</option>
            {EXPERIENCE_BANDS.map((b) => (
              <option key={b.label} value={b.years} className="text-kelele-dark">
                {b.label} yrs
              </option>
            ))}
          </select>
          <FieldError id={`apply-${ids.years}-error`} message={yearsError} />
        </div>
      </div>

      {specs.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <FieldLabel htmlFor={`apply-${ids.discipline}-spec`}>
            Specialisation (optional, up to two)
          </FieldLabel>
          {canAddSpec && (
            <select
              id={`apply-${ids.discipline}-spec`}
              value=""
              onChange={(e) => {
                if (e.target.value) {
                  onChange({ specifications: [...row.specifications, e.target.value] });
                }
              }}
              className={inputClass() + " text-kelele-gray-mid"}
            >
              <option value="">
                {row.specifications.length === 0 ? "Add a specialisation" : "Add a second one"}
              </option>
              {unpicked.map((s) => (
                <option key={s} value={s} className="text-kelele-dark">
                  {s}
                </option>
              ))}
            </select>
          )}
          {row.specifications.length === 0 ? (
            <p className="text-[12px] text-kelele-gray-mid">
              None picked, so you show as an allrounder.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {row.specifications.map((s) => (
                <span
                  key={s}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-kelele-pink-glow border border-kelele-pink text-[13px] text-kelele-pink"
                >
                  {s}
                  <button
                    type="button"
                    onClick={() =>
                      onChange({ specifications: row.specifications.filter((x) => x !== s) })
                    }
                    aria-label={`Remove ${s}`}
                  >
                    <X size={14} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
