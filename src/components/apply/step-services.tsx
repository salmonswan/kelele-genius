"use client";

import { Plus, X } from "lucide-react";
import { SERVICES_MAX_LENGTH, type ApplyForm } from "@/lib/apply/schema";
import type { PriceRange } from "@/types/creator";
import {
  FieldLabel,
  FormCard,
  OptionCard,
  TextField,
} from "./form-primitives";
import { useFocusNew } from "./use-focus-new";

const PRICE_OPTIONS: [PriceRange, string, string][] = [
  ["budget", "Budget", "Competitive rates"],
  ["mid", "Mid-range", "Market standard"],
  ["premium", "Premium", "Top-tier pricing"],
];

export function StepServices({
  form,
  set,
  errors = {},
}: {
  form: ApplyForm;
  set: (patch: Partial<ApplyForm>) => void;
  errors?: Record<string, string>;
}) {
  const focusNew = useFocusNew();

  function updateClient(index: number, value: string) {
    const next = [...form.clients];
    next[index] = value;
    set({ clients: next });
  }
  function removeClient(index: number) {
    set({ clients: form.clients.filter((_, i) => i !== index) });
  }

  return (
    <FormCard
      title="What do you offer?"
      subtitle="Describe your services and the clients you've worked with. This helps us match you with the right opportunities."
    >
      <TextField
        id="apply-services"
        error={errors.services}
        label={`Services (${SERVICES_MAX_LENGTH} Characters max)`}
        multiline
        rows={4}
        maxLength={SERVICES_MAX_LENGTH}
        hint="🚀 Let people know what you are offering. Are you mainly doing freelance gigs or do you represent a full production house? Do you have a dream client? Are you specialised in music videos or VFX for film? You get?"
        value={form.services}
        onChange={(v) => set({ services: v })}
        placeholder="e.g. Full-service motion design and 3D animation for commercials, explainers, and brand identity."
      />

      <div className="flex flex-col gap-2">
        <FieldLabel>Clients You&apos;ve Worked With (as paid projects)</FieldLabel>
        {form.clients.map((c, i) => (
          <div key={i} className="flex items-center gap-2">
            <input
              id={`apply-client-${i}`}
              aria-label={`Client ${i + 1}`}
              value={c}
              onChange={(e) => updateClient(i, e.target.value)}
              placeholder="e.g. MTN Uganda"
              className="flex-1 px-4 py-3 rounded-[10px] bg-kelele-gray-light border border-kelele-gray-border text-sm placeholder:text-kelele-gray-mid focus:outline-none focus:border-kelele-pink focus:border-[1.5px]"
            />
            <button
              type="button"
              onClick={() => removeClient(i)}
              className="text-kelele-gray-mid hover:text-kelele-dark"
              aria-label={`Remove client ${i + 1}`}
            >
              <X size={18} />
            </button>
          </div>
        ))}
        {form.clients.length >= 10 ? (
          <p className="text-[12px] text-kelele-gray-mid">
            You can list up to 10 clients. Remove one to add another.
          </p>
        ) : (
          <button
            type="button"
            onClick={() => {
              focusNew(`apply-client-${form.clients.length}`);
              set({ clients: [...form.clients, ""] });
            }}
            className="inline-flex items-center gap-2 self-start px-4 py-2.5 rounded-[10px] border border-kelele-gray-border text-sm font-semibold hover:bg-kelele-gray-light"
          >
            <Plus size={16} /> Add client
          </button>
        )}
      </div>

      <div className="mt-2 flex flex-col gap-2">
        <FieldLabel>Price Range</FieldLabel>
        {/* Not "private": the gallery's price filter and budget guide use it. */}
        <p className="-mt-1 text-[12px] text-kelele-gray-mid">
          Not shown on your profile. We only use it to match you with a
          client&apos;s budget.
        </p>
        <div className="grid grid-cols-3 gap-2">
          {PRICE_OPTIONS.map(([key, label, desc]) => (
            <OptionCard
              key={key}
              active={form.priceRange === key}
              onClick={() => set({ priceRange: key })}
              title={label}
              description={desc}
            />
          ))}
        </div>
      </div>
    </FormCard>
  );
}
