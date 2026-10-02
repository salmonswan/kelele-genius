import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Tests that need a real Firestore transaction. Run through
// `npm run test:emulator`, which starts the emulator under a demo- project
// id, so nothing here can reach a real project.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.emulator.test.ts"],
  },
});
