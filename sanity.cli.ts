import { defineCliConfig } from "sanity/cli";

// Gives the `sanity` CLI its project context so commands like
// `npx sanity dataset list` work from the repo root.
//
// This deliberately does NOT import src/sanity/env.ts. That module throws when
// the variables are absent, and the Sanity CLI does not load this app's
// .env.local, so importing it would make every CLI command fail with a missing
// variable error instead of doing its job. The project id is not a secret: it
// is inlined in the client bundle and appears in every API URL. The literal is
// the fallback so the commands work from any shell.
export default defineCliConfig({
  api: {
    projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ?? "4gcqv0s2",
    dataset: process.env.NEXT_PUBLIC_SANITY_DATASET ?? "staging",
  },
});
