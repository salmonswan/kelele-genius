"use client";

import { BIO_MAX_LENGTH, type ApplyForm } from "@/lib/apply/schema";
import type { CompanyRole } from "@/types/creator";
import { ChipToggle, FieldLabel, FormCard, SelectField, TextField } from "./form-primitives";
import { UGANDA_DISTRICTS } from "@/lib/uganda-districts";

const COMPANY_ROLES: [CompanyRole, string][] = [
  ["founder", "Founder"],
  ["coFounder", "Co-Founder"],
  ["employee", "Employee"],
  ["none", "N/A"],
];

export function StepAbout({
  form,
  set,
  errors = {},
}: {
  form: ApplyForm;
  set: (patch: Partial<ApplyForm>) => void;
  errors?: Record<string, string>;
}) {
  return (
    <FormCard
      title="Tell us about yourself"
      subtitle="This information helps clients understand who you are. Be authentic. Your personality matters."
    >
      <TextField
        id="apply-name"
        error={errors.name}
        label="Full Name"
        required
        value={form.name}
        onChange={(v) => set({ name: v })}
        placeholder="e.g. Amara Nakato"
      />
      <TextField
        id="apply-artistName"
        label="Also known as"
        value={form.artistName}
        onChange={(v) => set({ artistName: v })}
        placeholder="Your nickname, e.g. DJ Esco"
      />
      <TextField
        id="apply-company"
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
        id="apply-bio"
        error={errors.bio}
        label={`Your Creator Statement (${BIO_MAX_LENGTH} Characters max)`}
        required
        multiline
        rows={3}
        maxLength={BIO_MAX_LENGTH}
        value={form.bio}
        onChange={(v) => set({ bio: v })}
        hint="One punchy sentence about you as a Creator, starting with your Name, like: “James is a multitalented artist and designer…”"
      />
      <SelectField
        id="apply-location"
        error={errors.location}
        label="District"
        required
        value={form.location}
        onChange={(v) => set({ location: v })}
        placeholder="Choose your district"
        options={UGANDA_DISTRICTS}
      />
      <TextField
        id="apply-email"
        error={errors.email}
        label="Email Address"
        required
        type="email"
        value={form.email}
        onChange={(v) => set({ email: v })}
        placeholder="you@example.com"
      />
      <TextField
        id="apply-phone"
        error={errors.phone}
        label="Phone Number"
        required
        type="tel"
        value={form.phone}
        onChange={(v) => set({ phone: v })}
        placeholder="+256 700 123 456"
      />
      <TextField
        id="apply-whatsapp"
        label="WhatsApp (Repeat if it's the same as phone)"
        type="tel"
        value={form.whatsapp}
        onChange={(v) => set({ whatsapp: v })}
        placeholder="+256 700 123 456"
      />
    </FormCard>
  );
}
