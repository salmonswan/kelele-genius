"use client";

import { NextStudio } from "next-sanity/studio";
import config from "../../../../sanity.config";

// sanity.config.ts pulls in the full Sanity studio library, including `swr`.
// Importing it here, behind the "use client" boundary, keeps that whole
// dependency tree out of the Server Component graph. Importing it directly
// in page.tsx (a Server Component) puts it in the RSC module graph instead,
// where Turbopack resolves `swr` under the `react-server` export condition
// (a build with no default export) and the production build fails.
export function StudioClient() {
  return <NextStudio config={config} />;
}
