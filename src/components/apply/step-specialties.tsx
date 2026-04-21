"use client";

import { X } from "lucide-react";
import type { ApplyForm } from "@/lib/apply/schema";
import { softwareList, specialtyLabels } from "@/lib/constants";
import type { Specialty } from "@/types/creator";
import {
  ChipToggle,
  FieldLabel,
  FormCard,
  TextField,
} from "./form-primitives";

const ALL_SPECIALTIES = Object.keys(specialtyLabels) as Specialty[];

export function StepSpecialties({
  form,
  set,
}: {
  form: ApplyForm;
  set: (patch: Partial<ApplyForm>) => void;
}) {
  function toggleSpecialty(sp: Specialty) {
    const has = form.specialties.includes(sp);
    if (has) {
      set({ specialties: form.specialties.filter((x) => x !== sp) });
    } else if (form.specialties.length < 5) {
      set({ specialties: [...form.specialties, sp] });
    }
  }

  function toggleSoftware(sw: string) {
    const has = form.software.includes(sw);
    set({
      software: has
        ? form.software.filter((x) => x !== sw)
        : [...form.software, sw],
    });
  }

  function addCustomSoftware() {
    const v = form.customSoftware.trim();
    if (!v || form.software.includes(v)) return;
    set({
      software: [...form.software, v],
      customSoftware: "",
    });
  }

  const customEntries = form.software.filter((s) => !softwareList.includes(s));

  return (
    <FormCard
      title="Industries & Tools"
      subtitle="What industries do you work in, and what tools do you use? This helps clients find the right fit."
    >
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <FieldLabel>Specialties</FieldLabel>
          <span className="text-xs text-kelele-gray-mid">
            {form.specialties.length}/5
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {ALL_SPECIALTIES.map((sp) => (
            <ChipToggle
              key={sp}
              active={form.specialties.includes(sp)}
              onClick={() => toggleSpecialty(sp)}
            >
              {specialtyLabels[sp]}
            </ChipToggle>
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <FieldLabel>Software &amp; Tools</FieldLabel>
          <span className="text-xs text-kelele-gray-mid">
            {form.software.length} selected
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {softwareList.map((sw) => (
            <ChipToggle
              key={sw}
              active={form.software.includes(sw)}
              onClick={() => toggleSoftware(sw)}
            >
              {sw}
            </ChipToggle>
          ))}
        </div>

        <div className="flex items-end gap-2 mt-2">
          <div className="flex-1">
            <TextField
              label=""
              value={form.customSoftware}
              onChange={(v) => set({ customSoftware: v })}
              placeholder="Add custom tool..."
            />
          </div>
          <button
            type="button"
            onClick={addCustomSoftware}
            className="h-[46px] px-5 rounded-[10px] border border-kelele-gray-border text-sm font-semibold hover:bg-kelele-gray-light"
          >
            Add
          </button>
        </div>

        {customEntries.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {customEntries.map((s) => (
              <span
                key={s}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-kelele-pink-glow border border-kelele-pink text-[13px] text-kelele-pink"
              >
                {s}
                <button
                  type="button"
                  onClick={() => toggleSoftware(s)}
                  aria-label={`Remove ${s}`}
                >
                  <X size={14} />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </FormCard>
  );
}
