"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { UserRound } from "lucide-react";
import { BIO_MAX_LENGTH, type ApplyForm } from "@/lib/apply/schema";
import type { CompanyRole } from "@/types/creator";
import { buildInitials } from "@/types/user";
import { ChipToggle, FieldLabel, FormCard, SelectField, TextField } from "./form-primitives";
import { UGANDA_DISTRICTS } from "@/lib/uganda-districts";
import { PhotoCropper } from "./photo-cropper";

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
      subtitle="This information helps clients understand who you are. Be authentic — your personality matters."
    >
      <PhotoField form={form} set={set} />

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
        placeholder="Your nickname or artist name, e.g. DJ Esco"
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
        id="apply-bio"
        error={errors.bio}
        label="Your Creator Statement"
        required
        multiline
        rows={3}
        maxLength={BIO_MAX_LENGTH}
        value={form.bio}
        onChange={(v) => set({ bio: v })}
        placeholder="One punchy sentence about you as a Creator, starting with your Name, like: “James is a multitalented artist and designer…”"
      />
    </FormCard>
  );
}

function PhotoField({
  form,
  set,
}: {
  form: ApplyForm;
  set: (patch: Partial<ApplyForm>) => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [cropperOpen, setCropperOpen] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // The object URL for the cropped blob is created here, in response to the
  // blob changing, and revoked on the way out. Never create one during
  // render: step-samples.tsx does that for its own previews and leaks a URL
  // on every re-render.
  useEffect(() => {
    if (!form.photoFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(form.photoFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [form.photoFile]);

  const hasPhoto = !!(form.photoFile || form.photoUrl);
  const initials = form.name.trim() ? buildInitials(form.name.trim()) : "";

  function pickFile(file: File | null) {
    setFileError(null);
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      setFileError("Please choose an image file.");
      return;
    }
    setPendingFile(file);
    setCropperOpen(true);
  }

  function closeCropper() {
    setCropperOpen(false);
    setPendingFile(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  function removePhoto() {
    set({ photoFile: null, photoUrl: null });
    if (fileRef.current) fileRef.current.value = "";
  }

  return (
    <div className="flex items-center gap-4">
      <div className="relative w-20 h-20 shrink-0 rounded-full overflow-hidden bg-kelele-gray-light border-[3px] border-white shadow-[0_3px_10px_rgba(0,0,0,0.15)]">
        {previewUrl ? (
          <Image
            src={previewUrl}
            alt="Profile photo"
            width={80}
            height={80}
            unoptimized
            className="w-full h-full object-cover"
          />
        ) : form.photoUrl ? (
          <Image
            src={form.photoUrl}
            alt="Profile photo"
            width={80}
            height={80}
            unoptimized
            className="w-full h-full object-cover"
          />
        ) : initials ? (
          <div className="w-full h-full flex items-center justify-center text-xl font-heading font-bold text-kelele-pink">
            {initials}
          </div>
        ) : (
          <div className="w-full h-full flex items-center justify-center text-kelele-gray-mid">
            <UserRound size={28} />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <FieldLabel>Profile Photo</FieldLabel>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
        />
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="px-4 py-2.5 rounded-[10px] border border-kelele-gray-border text-sm font-semibold hover:bg-kelele-gray-light"
          >
            {hasPhoto ? "Change photo" : "Add photo"}
          </button>
          {hasPhoto && (
            <button
              type="button"
              onClick={removePhoto}
              className="text-[13px] font-semibold text-kelele-gray-mid hover:text-kelele-dark"
            >
              Remove
            </button>
          )}
        </div>
        {fileError && (
          <span className="text-[12px] text-kelele-pink">{fileError}</span>
        )}
      </div>

      {pendingFile && (
        <PhotoCropper
          file={pendingFile}
          open={cropperOpen}
          onCancel={closeCropper}
          onCropped={(blob) => {
            set({ photoFile: blob, photoUrl: null });
            closeCropper();
          }}
        />
      )}
    </div>
  );
}
