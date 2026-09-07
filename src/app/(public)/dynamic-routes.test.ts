import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The frozen-page bug this feature exists to fix (see README's "How
// publishing reaches the live site") comes back the instant one of these
// routes is prerendered instead of rendered per request. Nothing else in the
// test suite catches that regression: the build still succeeds and the page
// still renders correctly either way, it just goes stale for up to an hour
// after a publish. This reads the actual route files rather than importing
// them, because importing pulls in the Sanity client module, which throws at
// import time unless the full env is configured, and that would test the
// environment instead of the opt-out.
const ROUTES = [
  "./about/page.tsx",
  "./blog/page.tsx",
  "./blog/[slug]/page.tsx",
] as const;

describe("content routes stay dynamic", () => {
  it.each(ROUTES)("%s exports force-dynamic", (relativePath) => {
    const source = readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), "utf8");
    expect(source).toMatch(/export const dynamic = ["']force-dynamic["'];/);
  });
});
