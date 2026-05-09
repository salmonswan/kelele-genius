"use client";

import { useState } from "react";
import { CheckCircle2, Globe, MapPin, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { useFilterStore } from "@/stores/filters";
import { useLocations } from "@/hooks/use-filtered-creators";
import { skillsList } from "@/lib/constants";
import type { PriceRange } from "@/types/creator";

const BUDGET_OPTIONS: [PriceRange, string, string][] = [
  ["budget", "Budget", "Affordable rates, great value"],
  ["mid", "Mid-range", "Balanced quality and cost"],
  ["premium", "Premium", "Top-tier talent, premium rates"],
];

const LEVEL_OPTIONS: [number, string, string][] = [
  [1, "Emerging", "Fresh talent, building their portfolio"],
  [2, "Skilled", "Proven work across multiple projects"],
  [3, "Expert", "Top-tier professionals, industry leaders"],
];

export function GuideWizard({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const setSkill = useFilterStore((s) => s.setSkill);
  const setPrice = useFilterStore((s) => s.setPrice);
  const setLocation = useFilterStore((s) => s.setLocation);
  const setLevel = useFilterStore((s) => s.setLevel);

  const locations = useLocations();

  const [step, setStep] = useState(0);
  const [selSkill, setSelSkill] = useState<string | null>(null);
  const [selPrice, setSelPrice] = useState<PriceRange | null>(null);
  const [selLocation, setSelLocation] = useState<string | null>(null);
  const [selLevel, setSelLevel] = useState<number | null>(null);

  const totalSteps = 4;

  function reset() {
    setStep(0);
    setSelSkill(null);
    setSelPrice(null);
    setSelLocation(null);
    setSelLevel(null);
  }

  function close(apply: boolean) {
    if (apply) {
      if (selSkill) setSkill(selSkill);
      if (selPrice) setPrice(selPrice);
      if (selLocation) setLocation(selLocation);
      if (selLevel !== null) setLevel(selLevel);
    }
    onOpenChange(false);
    setTimeout(reset, 200);
  }

  function next() {
    if (step < totalSteps - 1) setStep(step + 1);
    else close(true);
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && close(false)}>
      <DialogContent
        showCloseButton={false}
        className="w-[460px] max-w-full sm:max-w-[460px] gap-0 p-0 rounded-2xl overflow-hidden border-0"
      >
        <div className="px-7 pt-6 pb-0 flex items-start">
          <div className="flex-1">
            <DialogTitle className="font-heading font-bold text-xl">
              Find your match
            </DialogTitle>
            <p className="mt-1 text-[13px] text-kelele-gray-mid">
              Answer a few quick questions to filter the directory.
            </p>
          </div>
          <button
            type="button"
            onClick={() => close(false)}
            className="p-1.5 rounded-md text-kelele-gray-mid hover:bg-kelele-gray-light"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 flex justify-center gap-1.5">
          {Array.from({ length: totalSteps }).map((_, i) => (
            <span
              key={i}
              className={
                i === step
                  ? "w-6 h-2 rounded bg-kelele-pink"
                  : i < step
                    ? "w-2 h-2 rounded bg-kelele-pink-light"
                    : "w-2 h-2 rounded bg-kelele-gray-border"
              }
            />
          ))}
        </div>

        <div className="px-7 mt-5 min-h-[260px]">
          {step === 0 && (
            <StepSkill selected={selSkill} onSelect={setSelSkill} />
          )}
          {step === 1 && (
            <StepBudget selected={selPrice} onSelect={setSelPrice} />
          )}
          {step === 2 && (
            <StepLocation
              locations={locations}
              selected={selLocation}
              onSelect={setSelLocation}
            />
          )}
          {step === 3 && (
            <StepLevel selected={selLevel} onSelect={setSelLevel} />
          )}
        </div>

        <div className="px-7 py-6 flex items-center">
          <button
            type="button"
            onClick={() => close(false)}
            className="text-[13px] text-kelele-gray-mid hover:text-kelele-dark"
          >
            Skip
          </button>
          <div className="flex-1" />
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              className="mr-2 px-5 py-3 rounded-[10px] border border-kelele-gray-border text-sm font-semibold hover:bg-kelele-gray-light"
            >
              Back
            </button>
          )}
          <button
            type="button"
            onClick={next}
            className="px-6 py-3 rounded-[10px] bg-kelele-pink text-white text-sm font-semibold hover:bg-kelele-pink-dark"
          >
            {step === totalSteps - 1 ? "Find Creators" : "Next"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="font-heading font-semibold text-[15px] text-kelele-dark">
      {children}
    </h2>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "px-3.5 py-2 rounded-full border text-[13px] font-medium transition-colors " +
        (active
          ? "bg-kelele-pink border-kelele-pink text-white"
          : "bg-kelele-gray-light border-kelele-gray-border text-kelele-dark hover:bg-kelele-gray-border")
      }
    >
      {children}
    </button>
  );
}

function OptionCard({
  active,
  onClick,
  title,
  description,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  description: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "w-full text-left p-3.5 rounded-xl transition-colors flex items-start " +
        (active
          ? "bg-kelele-pink-glow border-[1.5px] border-kelele-pink"
          : "bg-white border border-kelele-gray-border hover:border-kelele-gray-mid")
      }
    >
      <div className="flex-1">
        <div
          className={
            "text-sm font-semibold " +
            (active ? "text-kelele-pink" : "text-kelele-dark")
          }
        >
          {title}
        </div>
        <div className="text-sm text-kelele-gray-mid">{description}</div>
      </div>
      {active && (
        <CheckCircle2 size={20} className="text-kelele-pink shrink-0 ml-2" />
      )}
    </button>
  );
}

function StepSkill({
  selected,
  onSelect,
}: {
  selected: string | null;
  onSelect: (v: string | null) => void;
}) {
  return (
    <>
      <SectionTitle>What kind of creative do you need?</SectionTitle>
      <div className="mt-3.5 flex flex-wrap gap-2">
        {skillsList.map((s) => (
          <Chip
            key={s}
            active={selected === s}
            onClick={() => onSelect(selected === s ? null : s)}
          >
            {s}
          </Chip>
        ))}
      </div>
    </>
  );
}

function StepBudget({
  selected,
  onSelect,
}: {
  selected: PriceRange | null;
  onSelect: (v: PriceRange | null) => void;
}) {
  return (
    <>
      <SectionTitle>What&apos;s your budget?</SectionTitle>
      <div className="mt-3.5 flex flex-col gap-2">
        {BUDGET_OPTIONS.map(([key, title, desc]) => (
          <OptionCard
            key={key}
            active={selected === key}
            onClick={() => onSelect(selected === key ? null : key)}
            title={title}
            description={desc}
          />
        ))}
      </div>
    </>
  );
}

function StepLocation({
  locations,
  selected,
  onSelect,
}: {
  locations: string[];
  selected: string | null;
  onSelect: (v: string | null) => void;
}) {
  return (
    <>
      <SectionTitle>Where should they be based?</SectionTitle>
      <div className="mt-3.5 flex flex-wrap gap-2">
        <Chip active={selected === null} onClick={() => onSelect(null)}>
          <span className="inline-flex items-center gap-1.5">
            <Globe size={14} /> Anywhere
          </span>
        </Chip>
        {locations.map((loc) => (
          <Chip
            key={loc}
            active={selected === loc}
            onClick={() => onSelect(selected === loc ? null : loc)}
          >
            <span className="inline-flex items-center gap-1.5">
              <MapPin size={14} /> {loc}
            </span>
          </Chip>
        ))}
      </div>
    </>
  );
}

function StepLevel({
  selected,
  onSelect,
}: {
  selected: number | null;
  onSelect: (v: number | null) => void;
}) {
  return (
    <>
      <SectionTitle>How experienced should they be?</SectionTitle>
      <div className="mt-3.5 flex flex-col gap-2">
        {LEVEL_OPTIONS.map(([lvl, title, desc]) => (
          <OptionCard
            key={lvl}
            active={selected === lvl}
            onClick={() => onSelect(selected === lvl ? null : lvl)}
            title={title}
            description={desc}
          />
        ))}
      </div>
    </>
  );
}
