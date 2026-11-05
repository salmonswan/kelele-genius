// The profile collage. Every tile keeps the shape of its own picture, so
// nothing is cropped, and the tiles still close into one rectangle.
//
// It works like cutting paper: the list is cut in two, the halves are set
// side by side (they share a height) or one above the other (they share a
// width), and each half is cut again until one picture is left. A row's
// shape is the sum of its parts' shapes; a stack's is the inverse of the sum
// of their inverses. Many random cuts are tried and the best one is kept.
//
// Order is kept: the first item always sits in the top left corner and the
// last one always touches the bottom right. A long list is split into
// several rectangles, one under the other, so the tiles stay a useful size
// on a phone.

// A shape is width divided by height.
export type Tile = { index: number; x: number; y: number; w: number; h: number };
// x and w are fractions of the block's width, y and h of its height.
export type CollageBlock = { aspect: number; tiles: Tile[] };

type Node =
  | { leaf: number; aspect: number }
  | { row: boolean; a: Node; b: Node; aspect: number };

export const MAX_PER_BLOCK = 6;
const TARGET = 1.25;
const TRIES = 300;

// The same seed always gives the same collage, so a profile does not
// reshuffle on every visit.
function random(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

export function seedFrom(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function join(row: boolean, a: Node, b: Node): Node {
  return { row, a, b, aspect: row ? a.aspect + b.aspect : 1 / (1 / a.aspect + 1 / b.aspect) };
}

function cut(shapes: number[], lo: number, hi: number, next: () => number, offset: number): Node {
  if (hi - lo === 1) return { leaf: lo + offset, aspect: shapes[lo] };
  const at = lo + 1 + Math.floor(next() * (hi - lo - 1));
  return join(next() < 0.5, cut(shapes, lo, at, next, offset), cut(shapes, at, hi, next, offset));
}

function place(n: Node, x: number, y: number, w: number, out: Tile[]) {
  // Units here are the block's width, for both directions.
  const h = w / n.aspect;
  if ("leaf" in n) {
    out.push({ index: n.leaf, x, y, w, h });
    return;
  }
  if (n.row) {
    const wa = h * n.a.aspect;
    place(n.a, x, y, wa, out);
    place(n.b, x + wa, y, w - wa, out);
  } else {
    const ha = w / n.a.aspect;
    place(n.a, x, y, w, out);
    place(n.b, x, y + ha, w, out);
  }
}

function score(n: Node, tiles: { w: number; h: number }[]): number {
  const height = 1 / n.aspect;
  const areas = tiles.map((t) => (t.w * t.h) / height);
  const even = 1 / tiles.length;
  let s = Math.abs(Math.log(n.aspect / TARGET)) * 2;
  // A tile far smaller than its fair share is hard to see.
  s += Math.max(0, 0.4 - Math.min(...areas) / even) * 6;
  // So is a sliver: a side under an eighth of the width.
  s += tiles.filter((t) => Math.min(t.w, t.h) < 0.125).length;
  return s;
}

// The search keeps every arrangement that scores close to the best one and
// picks among them by the seed. Keeping only the very best would give every
// profile with the same shapes the same collage.
const CLOSE_ENOUGH = 0.35;

function bestBlock(shapes: number[], offset: number, seed: number): CollageBlock {
  const found: { s: number; node: Node; tiles: Tile[] }[] = [];
  const tries = shapes.length === 1 ? 1 : TRIES;
  for (let t = 0; t < tries; t++) {
    const next = random(seed + t * 7919);
    const node = cut(shapes, 0, shapes.length, next, offset);
    const tiles: Tile[] = [];
    place(node, 0, 0, 1, tiles);
    found.push({ s: score(node, tiles), node, tiles });
  }
  const best = Math.min(...found.map((f) => f.s));
  const good = found.filter((f) => f.s <= best + CLOSE_ENOUGH);
  const pick = good[Math.floor(random(seed ^ 0x9e3779b9)() * good.length)];
  const height = 1 / pick.node.aspect;
  return {
    aspect: pick.node.aspect,
    tiles: pick.tiles.map((t) => ({ ...t, y: t.y / height, h: t.h / height })),
  };
}

// Splits n into as few blocks of at most MAX_PER_BLOCK as it can, of near
// equal size: 8 becomes 4 + 4, 7 becomes 4 + 3.
export function blockSizes(n: number): number[] {
  if (n <= 0) return [];
  const count = Math.ceil(n / MAX_PER_BLOCK);
  const base = Math.floor(n / count);
  return Array.from({ length: count }, (_, i) => base + (i < n % count ? 1 : 0));
}

// shapes[i] is item i's width over its height. Tiles carry the item's index.
export function collage(shapes: number[], seed: number): CollageBlock[] {
  const safe = shapes.map((a) => (Number.isFinite(a) && a > 0 ? Math.min(Math.max(a, 0.3), 4) : 4 / 3));
  const blocks: CollageBlock[] = [];
  let start = 0;
  for (const size of blockSizes(safe.length)) {
    blocks.push(bestBlock(safe.slice(start, start + size), start, seed + start));
    start += size;
  }
  return blocks;
}
