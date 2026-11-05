"use client";

import { useState } from "react";
import { Globe, MapPin, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { useFilterStore } from "@/stores/filters";
import { useLocations } from "@/hooks/use-filtered-creators";
import { skillsList } from "@/lib/constants";

export function GuideWizard({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const setSkill = useFilterStore((s) => s.setSkill);
  const setLocation = useFilterStore((s) => s.setLocation);

  const locations = useLocations();

  const [step, setStep] = useState(0);
  const [selSkill, setSelSkill] = useState<string | null>(null);
  const [selLocation, setSelLocation] = useState<string | null>(null);

  const totalSteps = 2;

  function reset() {
    setStep(0);
    setSelSkill(null);
    setSelLocation(null);
  }

  function close(apply: boolean) {
    if (apply) {
      if (selSkill) setSkill(selSkill);
      if (selLocation) setLocation(selLocation);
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
            <StepLocation
              locations={locations}
              selected={selLocation}
              onSelect={setSelLocation}
            />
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
