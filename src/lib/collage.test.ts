import { describe, expect, it } from "vitest";
import { collageSlots } from "./collage";

// Rows of the six-column grid, in order.
function rows(total: number): number[][] {
  const out: number[][] = [];
  let row: number[] = [];
  let used = 0;
  for (const s of collageSlots(total)) {
    row.push(s.span);
    used += s.span;
    if (used >= 6) {
      out.push(row);
      row = [];
      used = 0;
    }
  }
  if (row.length) out.push(row);
  return out;
}

describe("collageSlots", () => {
  it("lays three heroes out like the directory card", () => {
    expect(rows(3)).toEqual([[6], [3, 3]]);
  });

  it("never leaves a hole in any row, for every size up to the maximum", () => {
    // 3 heroes + 9 gallery + 3 videos + 5 projects = 20 tiles at most.
    for (let n = 1; n <= 20; n++) {
      for (const r of rows(n)) expect(r.reduce((a, b) => a + b, 0), `n=${n}`).toBe(6);
    }
  });

  it("stretches a lone last tile and shares a last pair", () => {
    expect(rows(4)).toEqual([[6], [3, 3], [6]]);
    expect(rows(5)).toEqual([[6], [3, 3], [3, 3]]);
    expect(rows(6)).toEqual([[6], [3, 3], [2, 2, 2]]);
    expect(rows(7)).toEqual([[6], [3, 3], [2, 2, 2], [6]]);
  });

  it("gives two tiles a full row each", () => {
    expect(rows(2)).toEqual([[6], [6]]);
  });
});
