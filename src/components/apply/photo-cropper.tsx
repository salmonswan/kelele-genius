"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cropDrawArgs } from "@/lib/apply/crop";

const OUTPUT_SIZE = 512;

// createImageBitmap with imageOrientation: "from-image" bakes a phone photo's
// EXIF rotation into the decoded pixels. A plain <img> src does the same in
// most browsers too, but only createImageBitmap lets us ask for it
// explicitly, so it is the primary path and the <img> fallback is for
// browsers (older Safari) where createImageBitmap is unavailable or ignores
// the option.
async function decodeUpright(
  file: File,
): Promise<{ draw: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: "from-image",
      });
      return {
        draw: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fall through to the <img> path below.
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image"));
      el.src = objectUrl;
    });
    return {
      draw: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

function encodeBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        // Some browsers return null for a webp request instead of throwing.
        // Fall back to jpeg before giving up.
        canvas.toBlob(
          (jpegBlob) => {
            if (jpegBlob) resolve(jpegBlob);
            else reject(new Error("Could not encode cropped image"));
          },
          "image/jpeg",
          0.9,
        );
      },
      "image/webp",
      0.9,
    );
  });
}

export function PhotoCropper({
  file,
  open,
  onCancel,
  onCropped,
}: {
  file: File;
  open: boolean;
  onCancel: () => void;
  onCropped: (blob: Blob) => void;
}) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [processing, setProcessing] = useState(false);
  const croppedAreaRef = useRef<Area | null>(null);

  // The object URL is created only in response to a new file/open, never
  // during render, and is revoked whenever it is replaced or the cropper
  // closes.
  useEffect(() => {
    if (!open) return;
    const url = URL.createObjectURL(file);
    // Setting state here is the point of the effect: the address can only be
    // made once the file is known, it must be released again in the cleanup
    // below, and the crop has to start from the top for each new picture.
    // Making it during render would leak an address on every re-render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setImageUrl(url);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    croppedAreaRef.current = null;
    return () => URL.revokeObjectURL(url);
  }, [file, open]);

  const onCropComplete = useCallback((_area: Area, areaPixels: Area) => {
    croppedAreaRef.current = areaPixels;
  }, []);

  async function confirm() {
    const area = croppedAreaRef.current;
    if (!area) {
      toast.error("Adjust the crop before confirming.");
      return;
    }
    setProcessing(true);
    let cleanup: (() => void) | null = null;
    try {
      const decoded = await decodeUpright(file);
      cleanup = decoded.cleanup;
      const { sx, sy, sw, sh, dw, dh } = cropDrawArgs(
        { width: decoded.width, height: decoded.height },
        area,
        OUTPUT_SIZE,
      );
      const canvas = document.createElement("canvas");
      canvas.width = dw;
      canvas.height = dh;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas is not supported");
      ctx.drawImage(decoded.draw, sx, sy, sw, sh, 0, 0, dw, dh);
      const blob = await encodeBlob(canvas);
      onCropped(blob);
    } catch (err) {
      console.error("Failed to crop profile photo", err);
      toast.error("Could not process that photo. Try a different one.");
    } finally {
      cleanup?.();
      setProcessing(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onCancel()}>
      <DialogContent
        showCloseButton={false}
        className="w-[420px] max-w-full sm:max-w-[420px] gap-0 p-0 rounded-2xl overflow-hidden border-0"
      >
        <div className="px-6 pt-5 pb-4">
          <DialogTitle className="font-heading font-bold text-lg">
            Position your photo
          </DialogTitle>
          <p className="mt-1 text-[13px] text-kelele-gray-mid">
            Drag to reposition, use the slider to zoom.
          </p>
        </div>

        <div className="relative w-full h-[320px] bg-kelele-dark">
          {imageUrl && (
            <Cropper
              image={imageUrl}
              crop={crop}
              zoom={zoom}
              aspect={1}
              cropShape="round"
              showGrid={false}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={onCropComplete}
            />
          )}
        </div>

        <div className="px-6 py-4 flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <span className="text-[13px] font-semibold text-kelele-gray-mid">
              Zoom
            </span>
            <input
              type="range"
              min={1}
              max={3}
              step={0.01}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="flex-1 accent-kelele-pink"
              aria-label="Zoom"
            />
          </div>

          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              disabled={processing}
              className="px-4 py-2.5 rounded-[10px] border border-kelele-gray-border text-sm font-semibold hover:bg-kelele-gray-light disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirm}
              disabled={processing || !imageUrl}
              className="px-6 py-2.5 rounded-[10px] bg-kelele-pink text-white text-sm font-semibold hover:bg-kelele-pink-dark disabled:opacity-40"
            >
              {processing ? "Processing..." : "Use photo"}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
