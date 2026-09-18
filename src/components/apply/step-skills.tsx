"use client";

import { Plus, X } from "lucide-react";
import type { ApplyForm, SideSkillEntry } from "@/lib/apply/schema";
import { disciplineSpecifications, skillsList } from "@/lib/constants";
import { experienceToLevel, levelLabel } from "@/types/creator";
import {
  ChipToggle,
  FieldError,
  FieldLabel,
  FormCard,
  SpecChip,
  ExperiencePicker,
} from "./form-primitives";

export function StepSkills({
  form,
  set,
  errors = {},
}: {
  form: ApplyForm;
  set: (patch: Partial<ApplyForm>) => void;
  errors?: Record<string, string>;
}) {
  const specs = form.mainDiscipline
    ? disciplineSpecifications[form.mainDiscipline] ?? []
    : [];

  function updateSideSkill(
    index: number,
    patch: Partial<SideSkillEntry>,
  ) {
    const next = [...form.sideSkills];
    next[index] = { ...next[index], ...patch };
    set({ sideSkills: next });
  }

  return (
    <FormCard
      title="What do you do?"
      subtitle="Select your main discipline and experience level. Be honest — we verify these against your portfolio."
    >
      <div
        id="apply-mainDiscipline"
        role="group"
        aria-labelledby="apply-mainDiscipline-label"
        aria-describedby={errors.mainDiscipline ? "apply-mainDiscipline-error" : undefined}
        tabIndex={-1}
        className="flex flex-col gap-2 focus:outline-none"
      >
        <span id="apply-mainDiscipline-label">
          <FieldLabel required>Main Discipline</FieldLabel>
        </span>
        <FieldError id="apply-mainDiscipline-error" message={errors.mainDiscipline} />
        <div className="flex flex-wrap gap-2">
          {skillsList.map((s) => (
            <ChipToggle
              key={s}
              tone="pink"
              active={form.mainDiscipline === s}
              onClick={() => {
                set({
                  mainDiscipline: s,
                  mainSpecification: null,
                  sideSkills: form.sideSkills.filter(
                    (e) => e.discipline !== s,
                  ),
                });
              }}
            >
              {s}
            </ChipToggle>
          ))}
        </div>
      </div>

      {form.mainDiscipline && specs.length > 0 && (
        <div className="flex flex-col gap-2">
          <FieldLabel>Specification</FieldLabel>
          <div className="flex flex-wrap gap-2">
            {specs.map((sp) => (
              <SpecChip
                key={sp}
                active={form.mainSpecification === sp}
                onClick={() =>
                  set({
                    mainSpecification:
                      form.mainSpecification === sp ? null : sp,
                  })
                }
              >
                {sp}
              </SpecChip>
            ))}
          </div>
        </div>
      )}

      {form.mainDiscipline && (
        <div id="apply-mainYears" tabIndex={-1} className="flex flex-col gap-2 focus:outline-none">
          <span id="apply-mainYears-label">
            <FieldLabel required>Years of Experience</FieldLabel>
          </span>
          <FieldError id="apply-mainYears-error" message={errors.mainYears} />
          <div className="flex flex-wrap items-center gap-3">
            <ExperiencePicker
              labelledBy="apply-mainYears-label"
              value={form.mainYears}
              onChange={(v) => set({ mainYears: v })}
            />
            {form.mainYears > 0 && (
              <span className="text-[13px] font-medium text-kelele-gray-mid">
                {levelLabel(experienceToLevel(form.mainYears))}
              </span>
            )}
          </div>
        </div>
      )}

      {form.mainDiscipline && (
        <div className="mt-2 flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <FieldLabel>Side Skills</FieldLabel>
            <span className="text-xs text-kelele-gray-mid">
              {form.sideSkills.length}/3
            </span>
          </div>

          {form.sideSkills.map((sk, i) => {
            const available = skillsList.filter(
              (s) =>
                s !== form.mainDiscipline &&
                !form.sideSkills.some((e, j) => j !== i && e.discipline === s),
            );
            const sideSpecs = sk.discipline
              ? disciplineSpecifications[sk.discipline] ?? []
              : [];
            return (
              <div
                key={i}
                className="p-4 rounded-xl border border-kelele-gray-border bg-white flex flex-col gap-2.5"
              >
                <div className="flex items-center">
                  <span className="text-[13px] font-semibold">
                    Side Skill {i + 1}
                  </span>
                  <div className="flex-1" />
                  <button
                    type="button"
                    onClick={() =>
                      set({
                        sideSkills: form.sideSkills.filter((_, j) => j !== i),
                      })
                    }
                    className="text-kelele-gray-mid hover:text-kelele-dark"
                    aria-label="Remove"
                  >
                    <X size={18} />
                  </button>
                </div>

                <select
                  value={sk.discipline ?? ""}
                  onChange={(e) =>
                    updateSideSkill(i, {
                      discipline: e.target.value || null,
                      specification: null,
                    })
                  }
                  className="px-4 py-3 rounded-[10px] bg-kelele-gray-light border border-kelele-gray-border text-sm focus:outline-none focus:border-kelele-pink focus:border-[1.5px]"
                >
                  <option value="">Select discipline</option>
                  {available.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>

                {sideSpecs.length > 0 && (
                  <select
                    value={sk.specification ?? ""}
                    onChange={(e) =>
                      updateSideSkill(i, {
                        specification: e.target.value || null,
                      })
                    }
                    className="px-4 py-3 rounded-[10px] bg-kelele-gray-light border border-kelele-gray-border text-sm focus:outline-none focus:border-kelele-pink focus:border-[1.5px]"
                  >
                    <option value="">Specification (optional)</option>
                    {sideSpecs.map((sp) => (
                      <option key={sp} value={sp}>
                        {sp}
                      </option>
                    ))}
                  </select>
                )}

                <div className="flex flex-col gap-1.5">
                  <span id={`apply-side-${i}-years`} className="text-[13px] text-kelele-gray-mid">
                    Years of experience
                  </span>
                  <ExperiencePicker
                    labelledBy={`apply-side-${i}-years`}
                    value={sk.years}
                    onChange={(v) => updateSideSkill(i, { years: v })}
                  />
                </div>
              </div>
            );
          })}

          {form.sideSkills.length < 3 && (
            <button
              type="button"
              onClick={() =>
                set({
                  sideSkills: [
                    ...form.sideSkills,
                    {
                      discipline: null,
                      specification: null,
                      years: 1,
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-2 self-start px-4 py-2.5 rounded-[10px] border border-kelele-gray-border text-sm font-semibold hover:bg-kelele-gray-light"
            >
              <Plus size={16} /> Add side skill
            </button>
          )}
        </div>
      )}
    </FormCard>
  );
}
