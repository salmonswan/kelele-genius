import { describe, expect, it } from "vitest";
import { blockSizes, collage, seedFrom } from "./collage";

const SHAPES = [16 / 9, 9 / 16, 4 / 3, 1, 4 / 5, 3 / 2, 2 / 3, 16 / 9, 21 / 9, 1, 3 / 2, 4 / 5, 16 / 9, 16 / 9, 16 / 9];
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

describe("collage", () => {
  it("keeps every picture's own shape and fills each rectangle exactly, for every size", () => {
    for (let n = 1; n <= SHAPES.length; n++) {
      const shapes = SHAPES.slice(0, n);
      const blocks = collage(shapes, 42);
      const seen = blocks.flatMap((b) => b.tiles.map((t) => t.index)).sort((a, b) => a - b);
      expect(seen, `n=${n}`).toEqual(shapes.map((_, i) => i));
      for (const b of blocks) {
        // Tiles cover the block with no gap and no overlap: their areas add
        // up to the whole, and none pokes outside it.
        const area = b.tiles.reduce((s, t) => s + t.w * t.h, 0);
        expect(near(area, 1), `n=${n} area ${area}`).toBe(true);
        for (const t of b.tiles) {
          expect(t.x >= -1e-9 && t.y >= -1e-9 && t.x + t.w <= 1 + 1e-9 && t.y + t.h <= 1 + 1e-9).toBe(true);
          // On screen a tile is (w * width) by (h * width / aspect).
          expect(near((t.w * b.aspect) / t.h, shapes[t.index]), `n=${n} tile ${t.index}`).toBe(true);
        }
      }
    }
  });

  it("puts the first item top left and the last one at the bottom right", () => {
    for (let n = 2; n <= SHAPES.length; n++) {
      const blocks = collage(SHAPES.slice(0, n), 7);
      const first = blocks[0].tiles.find((t) => t.index === 0)!;
      expect(near(first.x, 0) && near(first.y, 0), `n=${n}`).toBe(true);
      const lastBlock = blocks[blocks.length - 1];
      const last = lastBlock.tiles.find((t) => t.index === n - 1)!;
      expect(near(last.x + last.w, 1) && near(last.y + last.h, 1), `n=${n}`).toBe(true);
    }
  });

  it("gives the same collage for the same profile, and may differ between profiles", () => {
    const a = collage(SHAPES.slice(0, 8), seedFrom("creator-a"));
    expect(collage(SHAPES.slice(0, 8), seedFrom("creator-a"))).toEqual(a);
    const others = ["b", "c", "d", "e"].map((s) => JSON.stringify(collage(SHAPES.slice(0, 8), seedFrom(s))));
    expect(others.some((o) => o !== JSON.stringify(a))).toBe(true);
  });

  it("does not break on a shape it could not measure", () => {
    const blocks = collage([NaN, 0, Infinity, 1.5], 1);
    expect(blocks[0].tiles).toHaveLength(4);
    expect(Number.isFinite(blocks[0].aspect)).toBe(true);
  });

  it("keeps rectangles to six items, split evenly", () => {
    expect(blockSizes(0)).toEqual([]);
    expect(blockSizes(6)).toEqual([6]);
    expect(blockSizes(7)).toEqual([4, 3]);
    expect(blockSizes(8)).toEqual([4, 4]);
    expect(blockSizes(17)).toEqual([6, 6, 5]);
  });

  it("does not produce slivers for typical profiles", () => {
    for (let n = 2; n <= SHAPES.length; n++) {
      for (const b of collage(SHAPES.slice(0, n), seedFrom(`p${n}`))) {
        for (const t of b.tiles) expect(Math.min(t.w, t.h / b.aspect), `n=${n}`).toBeGreaterThan(0.1);
      }
    }
  });
});
