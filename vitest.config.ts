import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests cover pure logic only: the environment guard, the webhook tag
// mapping, and the migrated copy fixtures. Everything else in this feature is
// verified end to end against a real dataset, because a green unit suite says
// nothing about whether a publish actually reaches the live page.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "scripts/**/*.test.mjs"],
    // These need the Firestore emulator. npm run test:emulator runs them.
    exclude: ["**/node_modules/**", "**/*.emulator.test.ts"],
  },
});
