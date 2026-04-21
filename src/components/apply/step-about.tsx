"use client";

import type { ApplyForm } from "@/lib/apply/schema";
import type { CompanyRole } from "@/types/creator";
import { ChipToggle, FieldLabel, FormCard, TextField } from "./form-primitives";

const COMPANY_ROLES: [CompanyRole, string][] = [
  ["founder", "Founder"],
  ["coFounder", "Co-Founder"],
  ["employee", "Employee"],
  ["none", "N/A"],
];

export function StepAbout({
  form,
  set,
}: {
  form: ApplyForm;
  set: (patch: Partial<ApplyForm>) => void;
}) {
  return (
    <FormCard
      title="Tell us about yourself"
      subtitle="This information helps clients understand who you are. Be authentic — your personality matters."
    >
      <TextField
        label="Full Name"
        required
        value={form.name}
        onChange={(v) => set({ name: v })}
        placeholder="e.g. Amara Nakato"
      />
      <TextField
        label="Artist / Stage Name"
        value={form.artistName}
        onChange={(v) => set({ artistName: v })}
        placeholder="e.g. DJ Esco, Nyago Arts"
      />
      <TextField
        label="Email Address"
        required
        type="email"
        value={form.email}
        onChange={(v) => set({ email: v })}
        placeholder="you@example.com"
      />
      <TextField
        label="Phone Number"
        required
        type="tel"
        value={form.phone}
        onChange={(v) => set({ phone: v })}
        placeholder="+256 700 123 456"
      />
      <TextField
        label="WhatsApp (if different)"
        type="tel"
        value={form.whatsapp}
        onChange={(v) => set({ whatsapp: v })}
        placeholder="+256 700 123 456"
      />
      <TextField
        label="Company Name"
        value={form.company}
        onChange={(v) => set({ company: v })}
        placeholder="e.g. Studio Oroma"
      />

      {form.company.trim().length > 0 && (
        <div className="flex flex-col gap-2">
          <FieldLabel>Your Role</FieldLabel>
          <div className="flex flex-wrap gap-2">
            {COMPANY_ROLES.map(([value, label]) => (
              <ChipToggle
                key={value}
                active={form.companyRole === value}
                onClick={() => set({ companyRole: value })}
              >
                {label}
              </ChipToggle>
            ))}
          </div>
        </div>
      )}

      <TextField
        label="Location"
        required
        value={form.location}
        onChange={(v) => set({ location: v })}
        placeholder="e.g. Kampala"
      />
      <TextField
        label="Bio"
        required
        multiline
        rows={4}
        value={form.bio}
        onChange={(v) => set({ bio: v })}
        placeholder="Tell us what you do, your experience, and what makes your work unique. 2-3 sentences."
      />
    </FormCard>
  );
}
