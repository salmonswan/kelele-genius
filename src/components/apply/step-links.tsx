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
      subtitle="Add links to your online portfolios. Your videos go on the Uploads step. All fields are optional."
    >
      <Group title="Portfolio">
        <TextField
          id="apply-website"
          label="Website"
          value={form.website}
          onChange={(v) => set({ website: v })}
          placeholder="https://yoursite.com"
        />
      </Group>

      <Group title="Social media">
        <TextField
          id="apply-instagram"
          label="Instagram"
          value={form.instagram}
          onChange={(v) => set({ instagram: v })}
          placeholder="@yourhandle"
        />
        <TextField
          id="apply-youtube"
          label="YouTube"
          value={form.youtube}
          onChange={(v) => set({ youtube: v })}
          placeholder="https://youtube.com/@yourchannel"
        />
        <TextField
          id="apply-behance"
          label="Behance"
          value={form.behance}
          onChange={(v) => set({ behance: v })}
          placeholder="https://behance.net/yourname"
        />
        <TextField
          id="apply-linkedin"
          label="LinkedIn"
          value={form.linkedin}
          onChange={(v) => set({ linkedin: v })}
          placeholder="https://linkedin.com/in/yourname"
        />
      </Group>

      <Group title="Other resources">
        <TextField
          id="apply-otherLink"
          label="Other Link"
          value={form.otherLink}
          onChange={(v) => set({ otherLink: v })}
          placeholder="ArtStation, Vimeo, SoundCloud, etc."
        />

        <div className="flex flex-col gap-2">
          <FieldLabel>More links</FieldLabel>
          <p className="-mt-1 text-[13px] text-kelele-gray-mid">
            PDF portfolio, rate card, press kit, etc.
          </p>
          {form.externalLinks.map((e, i) => (
            <div
              key={i}
              className="flex items-center gap-2 p-3 rounded-[10px] border border-kelele-gray-border"
            >
              <input
                aria-label={`Resource ${i + 1} name`}
                value={e.label}
                onChange={(ev) => updateExt(i, { label: ev.target.value })}
                placeholder="Label"
                className="w-40 px-3 py-2.5 rounded-[10px] bg-kelele-gray-light border border-kelele-gray-border text-sm focus:outline-none focus:border-kelele-pink focus:border-[1.5px]"
              />
              <input
                type="url"
                inputMode="url"
                aria-label={`Resource ${i + 1} link`}
                value={e.url}
                onChange={(ev) => updateExt(i, { url: ev.target.value })}
                placeholder="URL"
                className="flex-1 px-3 py-2.5 rounded-[10px] bg-kelele-gray-light border border-kelele-gray-border text-sm focus:outline-none focus:border-kelele-pink focus:border-[1.5px]"
              />
              <button
                type="button"
                onClick={() => removeExt(i)}
                className="text-kelele-gray-mid hover:text-kelele-dark"
                aria-label={`Remove resource ${i + 1}`}
              >
                <X size={18} />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              set({
                externalLinks: [...form.externalLinks, { label: "", url: "" }],
              })
            }
            className="inline-flex items-center gap-2 self-start px-4 py-2.5 rounded-[10px] border border-kelele-gray-border text-sm font-semibold hover:bg-kelele-gray-light"
          >
            <Plus size={16} /> Add link
          </button>
        </div>
      </Group>
    </FormCard>
  );
}

// A heading over a few related link boxes: Portfolio, Social media and Other
// resources, as the Notion onboarding concept groups them.
function Group({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <h3 className="font-heading font-bold text-[15px] text-kelele-dark">
        {title}
      </h3>
      {children}
    </section>
  );
}
