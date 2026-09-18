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

    // The listener handles every failure we have actually observed. This sweep
    // is insurance for one the listener cannot see.
    //
    // Images arrive in server rendered HTML, so in principle the browser could
    // fetch and fail one before React hydrates, firing the error event while
    // nothing is listening. In practice that does not happen here, and it is
    // worth writing down why rather than leaving the next reader to guess.
    // The sanitiser puts loading="lazy" on every rich text image, a lazy image
    // is not fetched until after the load event, and the load event waits on
    // the same bundle hydration waits on. So the image cannot fail before the
    // listener is attached.
    //
    // That was measured, not assumed. Across four scenarios, including a
    // delayed asset and a delayed bundle, the listener fired every time and
    // this sweep never did. It stays because the reasoning above depends on
    // the sanitiser keeping loading="lazy". Drop that attribute and this sweep
    // becomes the only thing standing between a deleted file and a broken
    // frame on the page.
    //
    // A finished image reports complete. A finished image that failed also
    // reports a natural width of zero, and that pair is the only way to read
    // the outcome after the fact.
    for (const image of node.querySelectorAll("img")) {
      if (image.complete && image.naturalWidth === 0) {
        hide(image);
      }
    }

    return () => node.removeEventListener("error", onError, true);
  }, []);

  return <div ref={ref}>{children}</div>;
}
