import { describe, expect, it } from "vitest";
import { cropDrawArgs, type Rect } from "./crop";

const SOURCE = { width: 1000, height: 800 };

function assertInvariants(
  source: { width: number; height: number },
  result: ReturnType<typeof cropDrawArgs>,
  outputSize: number,
) {
  expect(result.sx).toBeGreaterThanOrEqual(0);
  expect(result.sy).toBeGreaterThanOrEqual(0);
  expect(result.sw).toBeGreaterThanOrEqual(1);
  expect(result.sh).toBeGreaterThanOrEqual(1);
  expect(result.sx + result.sw).toBeLessThanOrEqual(source.width);
  expect(result.sy + result.sh).toBeLessThanOrEqual(source.height);
  expect(result.dw).toBe(result.dh);
  expect(result.dw).toBe(Math.round(outputSize));
  expect(Number.isInteger(result.sx)).toBe(true);
  expect(Number.isInteger(result.sy)).toBe(true);
  expect(Number.isInteger(result.sw)).toBe(true);
  expect(Number.isInteger(result.sh)).toBe(true);
}

describe("cropDrawArgs", () => {
  it("passes an ordinary centred crop through unchanged", () => {
    const area: Rect = { x: 200, y: 150, width: 400, height: 400 };
    const result = cropDrawArgs(SOURCE, area, 512);
    expect(result).toEqual({ sx: 200, sy: 150, sw: 400, sh: 400, dw: 512, dh: 512 });
  });

  it("clamps a negative x or y to 0 without spilling off the far edge", () => {
    const result = cropDrawArgs(SOURCE, { x: -50, y: -30, width: 300, height: 300 }, 512);
    expect(result.sx).toBe(0);
    expect(result.sy).toBe(0);
    expect(result.sw).toBe(300);
    expect(result.sh).toBe(300);
    assertInvariants(SOURCE, result, 512);
  });

  it("pulls a rectangle running past the right or bottom edge back inside", () => {
    const result = cropDrawArgs(SOURCE, { x: 900, y: 700, width: 300, height: 300 }, 512);
    expect(result.sx + result.sw).toBe(SOURCE.width);
    expect(result.sy + result.sh).toBe(SOURCE.height);
    assertInvariants(SOURCE, result, 512);
  });

  it("reduces a rectangle larger than the source down to the source", () => {
    const result = cropDrawArgs(SOURCE, { x: -100, y: -100, width: 5000, height: 5000 }, 512);
    expect(result.sx).toBe(0);
    expect(result.sy).toBe(0);
    expect(result.sw).toBe(SOURCE.width);
    expect(result.sh).toBe(SOURCE.height);
    assertInvariants(SOURCE, result, 512);
  });

  it("still yields at least 1 for a degenerate zero or negative width or height", () => {
    const zero = cropDrawArgs(SOURCE, { x: 100, y: 100, width: 0, height: 0 }, 512);
    expect(zero.sw).toBeGreaterThanOrEqual(1);
    expect(zero.sh).toBeGreaterThanOrEqual(1);
    assertInvariants(SOURCE, zero, 512);

    const negative = cropDrawArgs(SOURCE, { x: 100, y: 100, width: -50, height: -50 }, 512);
    expect(negative.sw).toBeGreaterThanOrEqual(1);
    expect(negative.sh).toBeGreaterThanOrEqual(1);
    assertInvariants(SOURCE, negative, 512);
  });

  it("holds every invariant across a spread of random and extreme inputs", () => {
    const extremes = [
      -Infinity,
      Infinity,
      NaN,
      0,
      -1,
      -1e9,
      1e9,
      0.5,
      -0.5,
    ];
    const sources = [
      { width: 1000, height: 800 },
      { width: 1, height: 1 },
      { width: 3, height: 5000 },
    ];

    for (const source of sources) {
      for (const x of extremes) {
        for (const y of extremes) {
          for (const width of extremes) {
            for (const height of extremes) {
              const result = cropDrawArgs(source, { x, y, width, height }, 512);
              assertInvariants(source, result, 512);
            }
          }
        }
      }
    }

    // A second, randomized pass over the same property so this is not only
    // exercising the fixed extreme values above.
    let seed = 42;
    function rand() {
      // Deterministic PRNG so a failing case is reproducible.
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    }
    for (let i = 0; i < 500; i++) {
      // Real image dimensions are always positive integers (naturalWidth,
      // ImageBitmap.width, ...); the crop AREA is what arrives as nonsense.
      const source = {
        width: Math.round(1 + rand() * 4000),
        height: Math.round(1 + rand() * 4000),
      };
      const area: Rect = {
        x: (rand() - 0.5) * 8000,
        y: (rand() - 0.5) * 8000,
        width: (rand() - 0.3) * 4000,
        height: (rand() - 0.3) * 4000,
      };
      const outputSize = Math.floor(1 + rand() * 1024);
      const result = cropDrawArgs(source, area, outputSize);
      assertInvariants(source, result, outputSize);
    }
  });
});
