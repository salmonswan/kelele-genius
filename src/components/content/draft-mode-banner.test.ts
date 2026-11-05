import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// The exit link once pointed at a route that had been deleted, so every
// editor who left preview got a 404 and stayed stuck in draft mode.
describe("DraftModeBanner", () => {
  it("links to an exit route that exists", () => {
    const src = readFileSync(path.join(__dirname, "draft-mode-banner.tsx"), "utf8");
    const href = src.match(/href=\{`(\/api\/[^?`]+)/)?.[1];
    expect(href).toBe("/api/preview/disable");
    expect(existsSync(path.join(process.cwd(), "src/app", href!, "route.ts"))).toBe(true);
  });
});
