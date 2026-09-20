"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";
import { uploadImage } from "@/lib/firebase/storage";
import {
  newUploadToken,
  placeUploadedUrl,
  type UploadRegistry,
} from "@/lib/apply/uploads";
import type { SetForm } from "@/lib/apply/schema";

// A finished upload, either way round. Kept as one settled value rather than
// a rejected promise: nothing awaits these until submit time, and a rejected
// promise nobody is holding is reported by the browser as an unhandled error.
type Finished = { url: string } | { failed: true };

export interface Uploads {
  registry: UploadRegistry;
  /** Sends a picture and returns the token its slot should carry. */
  start: (blob: Blob) => string;
  /** Sends a failed picture again, keeping the same token. */
  retry: (token: string) => void;
  /** Called when a slot is cleared, so nothing is kept for a picture that is gone. */
  forget: (token: string | null) => void;
  /**
   * The address of a picture still on its way, once it lands. Null means it
   * did not make it. Submit uses this instead of the form, because the form
   * it captured is older than the uploads it is waiting for.
   */
  wait: (token: string) => Promise<string | null>;
}

const UploadsContext = createContext<Uploads | null>(null);

export function useUploads(): Uploads {
  const value = useContext(UploadsContext);
  if (!value) {
    // A picture slot outside the wizard would quietly stop uploading, and the
    // person would only find out at submit time, so say it here instead.
    throw new Error("A picture slot must sit inside <UploadsProvider>");
  }
  return value;
}

/**
 * Sends each picture as soon as it is picked rather than at submit time,
 * which is what made Submit sit for twenty seconds with nothing to show.
 *
 * This lives in the wizard, not in the picture slots. The slots belong to
 * one step and are thrown away the moment the person moves to the next, so
 * an upload owned by a slot would lose its result exactly when someone fills
 * the form at a normal pace. The wizard outlives every step.
 */
export function useUploadRunner(uid: string | null, set: SetForm): Uploads {
  const [registry, setRegistry] = useState<UploadRegistry>({});
  // Kept so a failed picture can be sent again without asking for it twice.
  const blobs = useRef(new Map<string, Blob>());
  const results = useRef(new Map<string, Promise<Finished>>());

  const send = useCallback(
    (token: string, blob: Blob) => {
      setRegistry((prev) => ({ ...prev, [token]: { state: "uploading" } }));
      const run = uploadImage(blob, uid ?? "").then(
        (url): Finished => {
          blobs.current.delete(token);
          setRegistry((prev) => {
            const next = { ...prev };
            delete next[token];
            return next;
          });
          // placeUploadedUrl returns nothing when no slot carries this token
          // any more, which is what happens if the picture was removed or
          // replaced while it was in the air. Writing it back would bring a
          // deleted picture back to life, so the result is dropped.
          set((prev) => placeUploadedUrl(prev, token, url) ?? {});
          return { url };
        },
        (err): Finished => {
          console.error("[apply] a picture did not upload", err);
          setRegistry((prev) => ({
            ...prev,
            [token]: { state: "failed", message: "This picture did not upload." },
          }));
          return { failed: true };
        },
      );
      results.current.set(token, run);
    },
    [uid, set],
  );

  const start = useCallback(
    (blob: Blob) => {
      const token = newUploadToken();
      blobs.current.set(token, blob);
      send(token, blob);
      return token;
    },
    [send],
  );

  const retry = useCallback(
    (token: string) => {
      const blob = blobs.current.get(token);
      if (!blob) return;
      send(token, blob);
    },
    [send],
  );

  const forget = useCallback((token: string | null) => {
    if (!token) return;
    blobs.current.delete(token);
    results.current.delete(token);
    setRegistry((prev) => {
      if (!(token in prev)) return prev;
      const next = { ...prev };
      delete next[token];
      return next;
    });
  }, []);

  const wait = useCallback(async (token: string) => {
    const run = results.current.get(token);
    if (!run) return null;
    const finished = await run;
    return "url" in finished ? finished.url : null;
  }, []);

  return { registry, start, retry, forget, wait };
}

export function UploadsProvider({
  value,
  children,
}: {
  value: Uploads;
  children: React.ReactNode;
}) {
  return <UploadsContext.Provider value={value}>{children}</UploadsContext.Provider>;
}
