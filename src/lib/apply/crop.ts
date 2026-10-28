// Pure geometry for the profile photo cropper, kept free of the DOM so it is
// testable without a browser. react-easy-crop reports the crop rectangle in
// source image pixels, and rounding plus float drift means it can hand back
// a rectangle that pokes slightly outside the image (or, on a fast drag,
// something wildly out of range). Canvas drawImage does not clamp for you:
// an out-of-bounds source rect either throws or draws garbage, so every
// value here is clamped before it ever reaches a canvas call.

export type Rect = { x: number; y: number; width: number; height: number };

export type DrawArgs = {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dw: number;
  dh: number;
};

// Clamps one axis (position + size) so that 0 <= pos, size >= 1 and
// pos + size <= bound, for any finite or non-finite input. Two passes:
// clamp in float space first, then round to integers and re-clamp, because
// rounding alone can push a value that was exactly at a boundary back out
// of range.
function clampAxis(
  rawPos: number,
  rawSize: number,
  bound: number,
): { pos: number; size: number } {
  let size = Number.isFinite(rawSize) ? rawSize : 1;
  size = Math.max(1, Math.min(size, bound));

  let pos = Number.isFinite(rawPos) ? rawPos : 0;
  pos = Math.max(0, Math.min(pos, bound - size));

  const roundedSize = Math.max(1, Math.min(Math.round(size), bound));
  const roundedPos = Math.max(0, Math.min(Math.round(pos), bound - roundedSize));

  return { pos: roundedPos, size: roundedSize };
}

// A real image's width/height are always positive integers (naturalWidth,
// ImageBitmap.width, ...), but this floors rather than rounds so that even a
// malformed or fractional source value can never let sx + sw exceed the
// caller's stated source.width.
function safeBound(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.floor(value));
}

export function cropDrawArgs(
  source: { width: number; height: number },
  area: Rect,
  outputSize: number,
): DrawArgs {
  const boundW = safeBound(source.width);
  const boundH = safeBound(source.height);

  const { pos: sx, size: sw } = clampAxis(area.x, area.width, boundW);
  const { pos: sy, size: sh } = clampAxis(area.y, area.height, boundH);

  const dw = Math.round(outputSize);

  return { sx, sy, sw, sh, dw, dh: dw };
}
