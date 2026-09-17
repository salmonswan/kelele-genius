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

    const hide = (image: HTMLImageElement) => {
      image.style.display = "none";
      console.error(`[rich-text] image failed to load and was hidden: ${image.src}`);
    };

    const onError = (event: Event) => {
      const target = event.target;
      if (target instanceof HTMLImageElement) {
        hide(target);
      }
    };

    node.addEventListener("error", onError, true);

    // The listener and this sweep each cover a failure the other cannot.
    //
    // The images arrive in server rendered HTML, so the browser starts
    // fetching them before React hydrates. An image that fails in that window
    // has already fired its error event by the time the listener goes on, and
    // nothing will fire it again. That window covers the common case: a file
    // deleted in the CMS fails on the very first attempt.
    //
    // A finished image reports complete. A finished image that failed also
    // reports a natural width of zero, and that pair is the only way to read
    // the outcome after the fact. The listener stays for everything that
    // fails later, such as an image still in flight now or one swapped in by
    // a later render.
    for (const image of node.querySelectorAll("img")) {
      if (image.complete && image.naturalWidth === 0) {
        hide(image);
      }
    }

    return () => node.removeEventListener("error", onError, true);
  }, []);

  return <div ref={ref}>{children}</div>;
}
