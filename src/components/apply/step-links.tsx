"use client";

import { Plus, X } from "lucide-react";
import type { ApplyForm, ExternalLinkEntry } from "@/lib/apply/schema";
import { FieldLabel, FormCard, TextField } from "./form-primitives";

export function StepLinks({
  form,
  set,
}: {
  form: ApplyForm;
  set: (patch: Partial<ApplyForm>) => void;
}) {
  function updateExt(index: number, patch: Partial<ExternalLinkEntry>) {
    const next = [...form.externalLinks];
    next[index] = { ...next[index], ...patch };
    set({ externalLinks: next });
  }
  function removeExt(index: number) {
    set({ externalLinks: form.externalLinks.filter((_, i) => i !== index) });
  }

  return (
    <FormCard
      title="Where can we find your work?"
      subtitle="Add links to your online portfolios and featured videos. All fields are optional."
    >
      <TextField
        label="Behance"
        value={form.behance}
        onChange={(v) => set({ behance: v })}
        placeholder="https://behance.net/yourname"
      />
      <TextField
        label="Instagram"
        value={form.instagram}
        onChange={(v) => set({ instagram: v })}
        placeholder="@yourhandle"
      />
      <TextField
        label="YouTube"
        value={form.youtube}
        onChange={(v) => set({ youtube: v })}
        placeholder="https://youtube.com/@yourchannel"
      />
      <TextField
        label="LinkedIn"
        value={form.linkedin}
        onChange={(v) => set({ linkedin: v })}
        placeholder="https://linkedin.com/in/yourname"
      />
      <TextField
        label="Website"
        value={form.website}
        onChange={(v) => set({ website: v })}
        placeholder="https://yoursite.com"
      />
      <TextField
        label="Other Link"
        value={form.otherLink}
        onChange={(v) => set({ otherLink: v })}
        placeholder="ArtStation, Vimeo, SoundCloud, etc."
      />
      <TextField
        label="Featured Video"
        value={form.featuredVideo}
        onChange={(v) => set({ featuredVideo: v })}
        placeholder="YouTube or Vimeo URL for your showreel"
      />

      <div className="mt-4 flex flex-col gap-2">
        <FieldLabel>Other Resources</FieldLabel>
        <p className="-mt-1 text-[13px] text-kelele-gray-mid">
          PDF portfolio, rate card, press kit, etc.
        </p>
        {form.externalLinks.map((e, i) => (
          <div
            key={i}
            className="flex items-center gap-2 p-3 rounded-[10px] border border-kelele-gray-border"
          >
            <input
              value={e.label}
              onChange={(ev) => updateExt(i, { label: ev.target.value })}
              placeholder="Label"
              className="w-40 px-3 py-2.5 rounded-[10px] bg-kelele-gray-light border border-kelele-gray-border text-sm focus:outline-none focus:border-kelele-pink focus:border-[1.5px]"
            />
            <input
              value={e.url}
              onChange={(ev) => updateExt(i, { url: ev.target.value })}
              placeholder="URL"
              className="flex-1 px-3 py-2.5 rounded-[10px] bg-kelele-gray-light border border-kelele-gray-border text-sm focus:outline-none focus:border-kelele-pink focus:border-[1.5px]"
            />
            <button
              type="button"
              onClick={() => removeExt(i)}
              className="text-kelele-gray-mid hover:text-kelele-dark"
              aria-label="Remove"
            >
              <X size={18} />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() =>
            set({
              externalLinks: [
                ...form.externalLinks,
                { label: "", url: "" },
              ],
            })
          }
          className="inline-flex items-center gap-2 self-start px-4 py-2.5 rounded-[10px] border border-kelele-gray-border text-sm font-semibold hover:bg-kelele-gray-light"
        >
          <Plus size={16} /> Add link
        </button>
      </div>
    </FormCard>
  );
}
