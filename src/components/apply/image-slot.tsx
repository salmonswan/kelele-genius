"use client";

import { useRef, useState } from "react";
import { ImageOff, Loader2, RotateCw, UploadCloud, X } from "lucide-react";
import type { ImageEntry } from "@/lib/apply/schema";
import { shrinkImage } from "@/lib/apply/shrink-image";
import { useObjectUrl } from "./use-object-url";
import { useUploads } from "./uploads-context";

// One picture: an upload button when empty, a preview with a remove button
// once filled. The picture is shrunk to the upload limit as soon as it is
// picked, so a refusal shows here rather than at submit time, and it starts
// going up straight away, so Submit has nothing left to wait for.
export function ImageSlot({
  id,
  entry,
  onChange,
  label,
  error,
  height = 150,
}: {
  id?: string;
  entry: ImageEntry;
  onChange: (next: ImageEntry) => void;
  label: string;
  error?: string;
  height?: number;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);
  const localUrl = useObjectUrl(entry.file);
  const uploads = useUploads();
  const upload = entry.token ? uploads.registry[entry.token] : undefined;
  // The picture the person just picked, shown from their own machine while
  // it goes up, so they never wait to see what they chose.
  const src = localUrl ?? entry.uploadedUrl;
  const message = upload?.state === "failed" ? upload.message : (pickError ?? error);

  async function pick(file: File | null) {
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    setPickError(null);
    if (!/^image\//.test(file.type)) {
      setPickError("Please choose a picture file (JPG, PNG or WebP).");
      return;
    }
    setBusy(true);
    try {
      const small = await shrinkImage(file);
      setBroken(false);
      // Whatever was in this slot is on its way out, so stop tracking its
      // upload before the new one takes its place.
      uploads.forget(entry.token);
      onChange({
        file: small,
        uploadedUrl: null,
        fileName: file.name,
        token: uploads.start(small),
      });
    } catch (err) {
      setPickError(err instanceof Error ? err.message : "We could not use this picture.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label={label}
        onChange={(e) => pick(e.target.files?.[0] ?? null)}
      />
      {src ? (
        <div className="relative rounded-lg overflow-hidden bg-kelele-gray-light" style={{ height }}>
          {broken ? (
            <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-kelele-gray-mid text-[12px]">
              <ImageOff size={22} />
              This picture could not be shown.
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={src}
              alt={label}
              className="w-full h-full object-cover"
              onError={() => setBroken(true)}
            />
          )}
          {upload && (
            <div
              role="status"
              className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 px-2 py-1.5 bg-black/60 text-white text-[12px]"
            >
              {upload.state === "uploading" ? (
                <>
                  <Loader2 size={13} className="animate-spin shrink-0" />
                  <span className="flex-1">Uploading</span>
                </>
              ) : (
                <>
                  <span className="flex-1">Did not upload</span>
                  <button
                    type="button"
                    onClick={() => entry.token && uploads.retry(entry.token)}
                    className="flex items-center gap-1 rounded px-1.5 py-0.5 bg-white/20 hover:bg-white/30"
                  >
                    <RotateCw size={12} />
                    Try again
                  </button>
                </>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setBroken(false);
              uploads.forget(entry.token);
              onChange({ file: null, uploadedUrl: null, fileName: null, token: null });
            }}
            className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80"
            aria-label={`Remove ${label.toLowerCase()}`}
          >
            <X size={16} />
          </button>
        </div>
      ) : (
        <button
          id={id}
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          aria-describedby={message && id ? `${id}-error` : undefined}
          className={
            "rounded-lg border bg-kelele-gray-light flex flex-col items-center justify-center gap-1 text-kelele-gray-mid hover:border-kelele-pink hover:text-kelele-pink transition-colors disabled:opacity-60 " +
            (message ? "border-kelele-pink border-[1.5px]" : "border-kelele-gray-border")
          }
          style={{ height }}
        >
          {busy ? <Loader2 size={24} className="animate-spin" /> : <UploadCloud size={26} />}
          <span className="text-[13px]">{busy ? "Preparing picture..." : label}</span>
        </button>
      )}
      {message && (
        <p id={id ? `${id}-error` : undefined} className="text-[12px] font-medium text-kelele-pink">
          {message}
        </p>
      )}
    </div>
  );
}
