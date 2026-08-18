import { required } from "./require-env";

// NEXT_PUBLIC_* values are inlined by Next at build time, which only works for
// literal property accesses. Never assemble one of these names from a variable.
export const projectId = required(
  "NEXT_PUBLIC_SANITY_PROJECT_ID",
  process.env.NEXT_PUBLIC_SANITY_PROJECT_ID,
);

export const dataset = required(
  "NEXT_PUBLIC_SANITY_DATASET",
  process.env.NEXT_PUBLIC_SANITY_DATASET,
);

// Pinned deliberately. Bumping it can change query semantics, so it is an
// edit somebody makes on purpose, not a value that drifts with the calendar.
export const apiVersion = "2026-08-01";

// Runtime only, and absent at build time by design, so it is never `required`
// here. Read it through this function rather than at module scope so nothing
// can capture an empty value during the build. The routes that need it check
// for it and fail loudly.
export function getReadToken(): string {
  return process.env.SANITY_API_READ_TOKEN ?? "";
}
