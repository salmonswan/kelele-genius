"use client";

import { useEffect, useState } from "react";

// A browser address for a picked picture, released again when the picture
// changes or the slot goes away. Created in an effect rather than during
// render, where every re-render would make (and leak) a new one.
export function useObjectUrl(blob: Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      // The address belongs to an outside resource (the browser's blob
      // store), so it has to be made and released here, in step with it.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setUrl(null);
      return;
    }
    const made = URL.createObjectURL(blob);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [blob]);
  return url;
}
