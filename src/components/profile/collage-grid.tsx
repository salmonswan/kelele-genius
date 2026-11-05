"use client";

import { useEffect, useMemo, useState } from "react";
import { collage, seedFrom } from "@/lib/collage";

// What a video or project tile is drawn at. A player is this shape.
export const VIDEO_SHAPE = 16 / 9;
// Used for a picture that cannot be measured (it failed to load, or took
// longer than MEASURE_TIMEOUT_MS).
const FALLBACK_SHAPE = 4 / 3;
const MEASURE_TIMEOUT_MS = 5000;

// Loads each picture once to learn its shape. Returns null until every one
// has answered or the timeout passes, so the collage is laid out once rather
// than jumping as pictures arrive.
export function useShapes(urls: (string | null)[]): (number | null)[] | null {
  const key = urls.join("\n");
  const [shapes, setShapes] = useState<{ key: string; value: (number | null)[] } | null>(null);
  useEffect(() => {
    let done = false;
    const value: (number | null)[] = urls.map(() => null);
    let left = urls.filter(Boolean).length;
    if (left === 0) return;
    const timer = setTimeout(() => {
      console.warn(`[collage] ${left} picture(s) not measured in time, drawn at 4:3`);
      finish();
    }, MEASURE_TIMEOUT_MS);
    function finish() {
      if (done) return;
      done = true;
      clearTimeout(timer);
      setShapes({ key, value: value.slice() });
    }
    urls.forEach((url, i) => {
      if (!url) return;
      const img = new window.Image();
      img.onload = () => {
        if (img.naturalWidth && img.naturalHeight) value[i] = img.naturalWidth / img.naturalHeight;
        if (--left === 0) finish();
      };
      img.onerror = () => {
        console.warn(`[collage] could not load ${url}, drawn at 4:3`);
        if (--left === 0) finish();
      };
      img.src = url;
    });
    return () => {
      done = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key stands for urls
  }, [key]);
  // Nothing to measure (only videos and projects): ready straight away.
  if (!urls.some(Boolean)) return urls.map(() => null);
  return shapes && shapes.key === key ? shapes.value : null;
}

// Draws the collage. shapes[i] is item i's width over its height; null means
// "unknown" and is drawn at 4:3. render(i) draws item i filling its tile.
export function CollageGrid({
  shapes,
  seed,
  render,
}: {
  shapes: (number | null)[] | null;
  seed: string;
  render: (index: number) => React.ReactNode;
}) {
  const blocks = useMemo(
    () => (shapes ? collage(shapes.map((s) => s ?? FALLBACK_SHAPE), seedFrom(seed)) : null),
    [shapes, seed],
  );
  if (!blocks) {
    return (
      <div
        className="w-full aspect-[4/3] rounded-xl bg-kelele-gray-border/60 animate-pulse"
        role="status"
        aria-label="Loading the gallery"
      />
    );
  }
  return (
    <div className="flex flex-col rounded-xl overflow-hidden">
      {blocks.map((b, bi) => (
        <div key={bi} className="relative w-full" style={{ aspectRatio: b.aspect }}>
          {b.tiles.map((t) => (
            <div
              key={t.index}
              className="absolute"
              style={{
                left: `calc(${t.x * 100}% + 1px)`,
                top: `calc(${t.y * 100}% + 1px)`,
                width: `calc(${t.w * 100}% - 2px)`,
                height: `calc(${t.h * 100}% - 2px)`,
              }}
            >
              {render(t.index)}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
