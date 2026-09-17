"use client";

import { useEffect, useRef } from "react";

// An <img> inside CMS HTML cannot carry its own error handler: the markup
// comes from the editor and the sanitiser strips inline event attributes,
// which it should. Without a handler, a file deleted in the CMS leaves a
// broken frame on the page.
//
// Image load failures do not bubble, so this listens in the capture phase on
// the wrapper instead of on each image.
export function ImageErrorGuard({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const onError = (event: Event) => {
      const target = event.target;
      if (target instanceof HTMLImageElement) {
        target.style.display = "none";
        console.error(`[rich-text] image failed to load and was hidden: ${target.src}`);
      }
    };

    node.addEventListener("error", onError, true);
    return () => node.removeEventListener("error", onError, true);
  }, []);

  return <div ref={ref}>{children}</div>;
}
