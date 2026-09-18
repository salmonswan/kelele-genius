import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";
import { describe, expect, it } from "vitest";
import { COLS, MIN_PER_COL } from "./background-columns";

const SOURCE = fileURLToPath(new URL("./background-columns.ts", import.meta.url));
const SIZES = [0, 1, 2, 5, 6, 7, 24];

// buildColumns pads each column in a loop, and a loop that never ends blocks
// the event loop, so vitest's per-test timeout can never fire: the worker
// spins and the whole suite wedges with nothing printed. Measured against the
// original implementation, which is why every call below is made in a child
// process we can kill. A hang then reads as a failed assertion.
function buildColumnsOutOfProcess(sizes: number[]): Record<number, number[][]> {
  const compiled = transformSync(readFileSync(SOURCE, "utf8"), {
    loader: "ts",
    format: "cjs",
  }).code;

  const driver = `
    const build = module.exports.buildColumns;
    const out = {};
    for (const n of ${JSON.stringify(sizes)}) {
      out[n] = build(Array.from({ length: n }, (_, i) => i));
    }
    process.stdout.write(JSON.stringify(out));
  `;

  const stdout = execFileSync(process.execPath, ["-e", compiled + driver], {
    timeout: 10_000,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return JSON.parse(stdout);
}

describe("buildColumns", () => {
  const results = buildColumnsOutOfProcess(SIZES);

  it.for(SIZES)("terminates and returns %i columns worth of cards", (size) => {
    const columns = results[size];
    expect(columns).toHaveLength(COLS);
  });

  it.for(SIZES.filter((n) => n > 0))(
    "fills every column to the minimum with %i cards",
    (size) => {
      for (const column of results[size]) {
        expect(column.length).toBeGreaterThanOrEqual(MIN_PER_COL);
      }
    },
  );

  // Nothing to repeat, so the caller supplies fallback cards instead. The one
  // case where a column is allowed to stay empty.
  it("returns empty columns when there are no cards", () => {
    expect(results[0]).toEqual(Array.from({ length: COLS }, () => []));
  });

  it("uses every card it was given", () => {
    const used = new Set(results[24].flat());
    expect(used.size).toBe(24);
  });

  it("deals cards round robin so a full column keeps its order", () => {
    expect(results[24][0].slice(0, 4)).toEqual([0, 6, 12, 18]);
  });

  it("pads a short column from the whole list, not from itself", () => {
    // Column 5 gets no card of its own when there are 5, so padding it from
    // the column would loop for ever and padding it with nothing would leave
    // a blank stripe down the login page.
    expect(results[5][5]).toHaveLength(MIN_PER_COL);
    expect(results[5][5].every((card) => card >= 0 && card < 5)).toBe(true);
  });
});
