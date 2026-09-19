"use client";

import { useState } from "react";
import { Search, X } from "lucide-react";
import { addTools, MAX_INDUSTRIES, MAX_TOOLS, type ApplyForm } from "@/lib/apply/schema";
import { softwareList, specialtyLabels } from "@/lib/constants";
import type { Specialty } from "@/types/creator";
import {
  ChipToggle,
  FieldError,
  FieldLabel,
  FormCard,
  inputClass,
} from "./form-primitives";

const ALL_SPECIALTIES = Object.keys(specialtyLabels) as Specialty[];

export function StepSpecialties({
  form,
  set,
  errors = {},
}: {
  form: ApplyForm;
  set: (patch: Partial<ApplyForm>) => void;
  errors?: Record<string, string>;
}) {
  const [query, setQuery] = useState("");
  // Says why typed tools were not added. It stays until the box changes.
  const [addRefusal, setAddRefusal] = useState("");

  const industriesFull = form.specialties.length >= MAX_INDUSTRIES;
  const industriesError = errors.specialties;

  function toggleSpecialty(sp: Specialty) {
    const has = form.specialties.includes(sp);
    if (!has && industriesFull) return;
    set({
      specialties: has
        ? form.specialties.filter((x) => x !== sp)
        : [...form.specialties, sp],
    });
  }

  const atLimit = form.software.length >= MAX_TOOLS;

  function toggleSoftware(sw: string) {
    const has = form.software.includes(sw);
    if (!has && atLimit) return;
    set({
      software: has
        ? form.software.filter((x) => x !== sw)
        : [...form.software, sw],
    });
  }

  function addCustomSoftware() {
    const next = addTools(form.software, form.customSoftware, softwareList);
    if (next.length > MAX_TOOLS) {
      // Nothing is added, and the typed text stays in the box.
      setAddRefusal(
        `That would make ${next.length} tools. You can pick up to ${MAX_TOOLS}, so remove some first.`,
      );
      return;
    }
    setAddRefusal("");
    set({ software: next, customSoftware: "" });
  }

  const q = query.trim().toLowerCase();
  const shown = q ? softwareList.filter((sw) => sw.toLowerCase().includes(q)) : softwareList;
  // While searching, picks the search hides are listed here so they are
  // never out of sight.
  const hiddenPicks = q ? form.software.filter((s) => softwareList.includes(s) && !shown.includes(s)) : [];
  const softwareError = errors.software;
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
            {form.specialties.length}/{MAX_INDUSTRIES}
          </span>
        </div>
        <div
          id="apply-specialties"
          tabIndex={-1}
          aria-describedby={industriesError ? "apply-specialties-error" : undefined}
          className="flex flex-wrap gap-2 focus:outline-none"
        >
          {ALL_SPECIALTIES.map((sp) => {
            const active = form.specialties.includes(sp);
            return (
              <ChipToggle
                key={sp}
                active={active}
                disabled={!active && industriesFull}
                onClick={() => toggleSpecialty(sp)}
              >
                {specialtyLabels[sp]}
              </ChipToggle>
            );
          })}
        </div>
        {industriesFull && !industriesError && (
          <p className="text-[12px] text-kelele-gray-mid">
            You have picked {MAX_INDUSTRIES}. Remove one to pick another.
          </p>
        )}
        <FieldError id="apply-specialties-error" message={industriesError} />
      </div>

      <div className="mt-4 flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <FieldLabel htmlFor="apply-tool-search">
            What software and hardware are you familiar with? (choose up to {MAX_TOOLS})
          </FieldLabel>
          <span className="text-xs text-kelele-gray-mid">
            {form.software.length}/{MAX_TOOLS}
          </span>
        </div>
        <div className="relative">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-kelele-gray-mid pointer-events-none"
          />
          <input
            id="apply-tool-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              // Enter would otherwise do nothing useful here.
              if (e.key === "Enter") e.preventDefault();
            }}
            placeholder="Search tools"
            className={inputClass() + " w-full pl-10"}
          />
        </div>

        {hiddenPicks.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] text-kelele-gray-mid">Also picked:</span>
            {hiddenPicks.map((s) => (
              <PickedTool key={s} name={s} onRemove={() => toggleSoftware(s)} />
            ))}
          </div>
        )}

        <div
          id="apply-software"
          tabIndex={-1}
          aria-describedby={softwareError ? "apply-software-error" : undefined}
          className="flex flex-wrap gap-2 focus:outline-none"
        >
          {shown.map((sw) => {
            const active = form.software.includes(sw);
            return (
              <ChipToggle
                key={sw}
                active={active}
                disabled={!active && atLimit}
                onClick={() => toggleSoftware(sw)}
              >
                {sw}
              </ChipToggle>
            );
          })}
        </div>
        {q && shown.length === 0 && (
          <p className="text-[13px] text-kelele-gray-mid">
            No tool on the list matches &ldquo;{query.trim()}&rdquo;. You can type it into the box below.
          </p>
        )}
        {atLimit && !softwareError && (
          <p className="text-[12px] text-kelele-gray-mid">
            You have picked {MAX_TOOLS}. Remove one to pick another.
          </p>
        )}
        <FieldError id="apply-software-error" message={softwareError} />

        <div className="mt-2 flex flex-col gap-1.5">
          <FieldLabel htmlFor="apply-custom-tools">Other tools not listed above</FieldLabel>
          <div className="flex gap-2">
            <input
              id="apply-custom-tools"
              value={form.customSoftware}
              onChange={(e) => {
                setAddRefusal("");
                set({ customSoftware: e.target.value });
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustomSoftware();
                }
              }}
              placeholder="e.g. Krita, Logic Pro, Unreal Engine"
              aria-describedby={
                addRefusal ? "apply-custom-tools-hint apply-custom-tools-error" : "apply-custom-tools-hint"
              }
              className={inputClass() + " flex-1 min-w-0"}
            />
            <button
              type="button"
              onClick={addCustomSoftware}
              className="h-[46px] px-5 rounded-[10px] border border-kelele-gray-border text-sm font-semibold hover:bg-kelele-gray-light"
            >
              Add
            </button>
          </div>
          <p id="apply-custom-tools-hint" className="text-[12px] text-kelele-gray-mid">
            Separate tools with commas.
          </p>
          <FieldError id="apply-custom-tools-error" message={addRefusal} />
        </div>

        {customEntries.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {customEntries.map((s) => (
              <PickedTool key={s} name={s} onRemove={() => toggleSoftware(s)} />
            ))}
          </div>
        )}
      </div>
    </FormCard>
  );
}

function PickedTool({ name, onRemove }: { name: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-kelele-pink-glow border border-kelele-pink text-[13px] text-kelele-pink">
      {name}
      <button type="button" onClick={onRemove} aria-label={`Remove ${name}`}>
        <X size={14} />
      </button>
    </span>
  );
}
