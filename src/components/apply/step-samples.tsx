"use client";

import { useRef } from "react";
import Image from "next/image";
import { AlertCircle, Plus, UploadCloud, X } from "lucide-react";
import type { ApplyForm, WorkSampleEntry } from "@/lib/apply/schema";
import { FormCard } from "./form-primitives";
import { PhotoField } from "./photo-field";

export function StepSamples({
  form,
  set,
  errors = {},
}: {
  form: ApplyForm;
  set: (patch: Partial<ApplyForm>) => void;
  errors?: Record<string, string>;
}) {
  const allDisciplines = [
    ...(form.mainDiscipline ? [form.mainDiscipline] : []),
    ...form.sideSkills
      .filter((s) => s.discipline !== null)
      .map((s) => s.discipline as string),
  ];

  function update(index: number, patch: Partial<WorkSampleEntry>) {
    const next = [...form.samples];
    next[index] = { ...next[index], ...patch };
    set({ samples: next });
  }
  function remove(index: number) {
    if (index < 3) return;
    set({ samples: form.samples.filter((_, i) => i !== index) });
  }

  return (
    <FormCard
      title="Show us your best work"
      subtitle="Add at least 3 work samples. Each needs a title, the skill it demonstrates, and a cover image. This is what we review during vetting."
    >
      <PhotoField form={form} set={set} />

      {form.samples.map((s, i) => (
        <SampleCard
          key={i}
          sample={s}
          index={i}
          disciplines={allDisciplines}
          onChange={(patch) => update(i, patch)}
          onRemove={() => remove(i)}
        />
      ))}

      {form.samples.length < 8 && (
        <button
          type="button"
          onClick={() =>
            set({
              samples: [
                ...form.samples,
                {
                  title: "",
                  skill: null,
                  file: null,
                  uploadedUrl: null,
                  fileName: null,
                },
              ],
            })
          }
          className="inline-flex items-center gap-2 self-start px-4 py-2.5 rounded-[10px] border border-kelele-gray-border text-sm font-semibold hover:bg-kelele-gray-light"
        >
          <Plus size={16} /> Add another sample
        </button>
      )}

      {errors.samples && (
        <div
          id="apply-samples"
          tabIndex={-1}
          role="alert"
          className="flex items-start gap-2.5 p-3.5 rounded-[10px] bg-kelele-pink-glow text-[13px] font-medium text-kelele-pink leading-relaxed focus:outline-none"
        >
          <AlertCircle size={18} className="shrink-0 mt-0.5" />
          <span>{errors.samples}</span>
        </div>
      )}

      <div className="mt-2 flex items-start gap-2.5 p-3.5 rounded-[10px] bg-kelele-orange-glow border border-kelele-orange/30 text-[13px] text-kelele-orange leading-relaxed">
        <AlertCircle size={18} className="shrink-0 mt-0.5" />
        <span>
          Minimum 3 samples required. Choose your best work — quality over
          quantity. We recommend recent work (last 2 years).
        </span>
      </div>
    </FormCard>
  );
}

function SampleCard({
  sample,
  index,
  disciplines,
  onChange,
  onRemove,
}: {
  sample: WorkSampleEntry;
  index: number;
  disciplines: string[];
  onChange: (patch: Partial<WorkSampleEntry>) => void;
  onRemove: () => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const previewUrl = sample.file
    ? URL.createObjectURL(sample.file)
    : sample.uploadedUrl;

  function pickFile(file: File | null) {
    if (!file) {
      onChange({ file: null, fileName: null });
      return;
    }
    if (!/^image\//.test(file.type)) return;
    onChange({
      file,
      fileName: file.name,
      uploadedUrl: null,
    });
  }

  return (
    <div className="p-5 rounded-xl border border-kelele-gray-border bg-white flex flex-col gap-3">
      <div className="flex items-center gap-2.5">
        <span className="w-7 h-7 rounded-lg bg-kelele-pink text-white text-[13px] font-bold flex items-center justify-center">
          {index + 1}
        </span>
        <span className="text-sm font-semibold text-kelele-dark">
          Sample {index + 1}
          {index < 3 && <span className="text-kelele-pink"> *</span>}
        </span>
        <div className="flex-1" />
        {index >= 3 && (
          <button
            type="button"
            onClick={onRemove}
            className="text-kelele-gray-mid hover:text-kelele-dark"
            aria-label="Remove sample"
          >
            <X size={18} />
          </button>
        )}
      </div>

      <input
        value={sample.title}
        onChange={(e) => onChange({ title: e.target.value })}
        placeholder='Project title, e.g. "MTN Brand Campaign"'
        className="px-4 py-3 rounded-[10px] bg-kelele-gray-light border border-kelele-gray-border text-sm placeholder:text-kelele-gray-mid focus:outline-none focus:border-kelele-pink focus:border-[1.5px]"
      />

      <select
        value={sample.skill ?? ""}
        onChange={(e) => onChange({ skill: e.target.value || null })}
        className="px-4 py-3 rounded-[10px] bg-kelele-gray-light border border-kelele-gray-border text-sm focus:outline-none focus:border-kelele-pink focus:border-[1.5px]"
      >
        <option value="">Skill demonstrated</option>
        {disciplines.map((d) => (
          <option key={d} value={d}>
            {d}
          </option>
        ))}
      </select>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
      />

      {previewUrl ? (
        <div className="relative rounded-lg overflow-hidden">
          <Image
            src={previewUrl}
            alt={sample.fileName ?? "Sample"}
            width={720}
            height={400}
            unoptimized
            className="w-full h-[180px] object-cover"
          />
          <button
            type="button"
            onClick={() =>
              onChange({
                file: null,
                fileName: null,
                uploadedUrl: null,
              })
            }
            className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80"
            aria-label="Remove image"
          >
            <X size={16} />
          </button>
          {sample.fileName && (
            <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/60 text-white text-[11px]">
              {sample.fileName}
            </span>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="h-[120px] rounded-lg border border-kelele-gray-border bg-kelele-gray-light flex flex-col items-center justify-center gap-1 text-kelele-gray-mid hover:border-kelele-pink hover:text-kelele-pink transition-colors"
        >
          <UploadCloud size={28} />
          <span className="text-[13px]">Upload cover image</span>
          <span className="text-[11px]">JPG, PNG — max 6 MB</span>
        </button>
      )}
    </div>
  );
}
