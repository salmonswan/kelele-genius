"use client";

import { useRef, useState } from "react";
import { Loader2, RotateCw, UserRound } from "lucide-react";
import type { ApplyForm, SetForm } from "@/lib/apply/schema";
import { shrinkImage } from "@/lib/apply/shrink-image";
import { buildInitials } from "@/types/user";
import { FieldError, FieldLabel } from "./form-primitives";
import { PhotoCropper } from "./photo-cropper";
import { useObjectUrl } from "./use-object-url";
import { useUploads } from "./uploads-context";

export const PHOTO_HINT =
  "🚀 You don’t have to look “corporate” by the way, we’d rather get a glimpse of your personality.";

export function PhotoField({
  form,
  set,
  error,
}: {
  form: ApplyForm;
  set: SetForm;
  error?: string;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [cropperOpen, setCropperOpen] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  const previewUrl = useObjectUrl(form.photoFile);
  const uploads = useUploads();
  const upload = form.photoToken ? uploads.registry[form.photoToken] : undefined;

  const hasPhoto = !!(form.photoFile || form.photoUrl);
  const initials = form.name.trim() ? buildInitials(form.name.trim()) : "";
  // Their own copy while it goes up, so the picture appears at once.
  const src = previewUrl ?? form.photoUrl;
  const message =
    upload?.state === "failed" ? upload.message : (fileError ?? error);

  function pickFile(file: File | null) {
    setFileError(null);
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      setFileError("Please choose a picture file (JPG, PNG or WebP).");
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
    uploads.forget(form.photoToken);
    set({ photoFile: null, photoUrl: null, photoToken: null });
    if (fileRef.current) fileRef.current.value = "";
  }

  return (
    // The label names the group, not the button: a label linked to a button
    // replaces the button's own words ("Add photo") for screen readers.
    <div role="group" aria-labelledby="apply-photo-label" className="flex flex-col gap-1.5">
      <span id="apply-photo-label">
        <FieldLabel required>Your Profile Picture</FieldLabel>
      </span>
      <p id="apply-photo-hint" className="text-[12px] text-kelele-gray-mid">
        {PHOTO_HINT}
      </p>
      <div className="mt-1 flex items-center gap-4">
        <div className="relative w-20 h-20 shrink-0 rounded-full overflow-hidden bg-kelele-gray-light border-[3px] border-white shadow-[0_3px_10px_rgba(0,0,0,0.15)]">
          {src && brokenSrc !== src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={src}
              alt="Profile picture"
              className="w-full h-full object-cover"
              onError={() => setBrokenSrc(src)}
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

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label="Profile picture file"
          onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
        />
        <div className="flex items-center gap-3">
          <button
            id="apply-photo"
            type="button"
            onClick={() => fileRef.current?.click()}
            aria-describedby={"apply-photo-hint" + (message ? " apply-photo-error" : "")}
            className={
              "px-4 py-2.5 rounded-[10px] border text-sm font-semibold whitespace-nowrap hover:bg-kelele-gray-light " +
              (message ? "border-kelele-pink border-[1.5px]" : "border-kelele-gray-border")
            }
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
      </div>
      {upload?.state === "uploading" && (
        <p role="status" className="flex items-center gap-1.5 text-[12px] text-kelele-gray-mid">
          <Loader2 size={12} className="animate-spin" />
          Uploading your picture
        </p>
      )}
      {upload?.state === "failed" && (
        <button
          type="button"
          onClick={() => form.photoToken && uploads.retry(form.photoToken)}
          className="self-start flex items-center gap-1.5 text-[12px] font-semibold text-kelele-pink hover:underline"
        >
          <RotateCw size={12} />
          Try again
        </button>
      )}
      <FieldError id="apply-photo-error" message={message} />

      {pendingFile && (
        <PhotoCropper
          file={pendingFile}
          open={cropperOpen}
          onCancel={closeCropper}
          onCropped={async (blob) => {
            closeCropper();
            try {
              const small = await shrinkImage(blob);
              // The old photo is on its way out; stop watching its upload
              // before the new one starts.
              uploads.forget(form.photoToken);
              set({ photoFile: small, photoUrl: null, photoToken: uploads.start(small) });
            } catch (err) {
              setFileError(err instanceof Error ? err.message : "We could not use this picture.");
            }
          }}
        />
      )}
    </div>
  );
}
