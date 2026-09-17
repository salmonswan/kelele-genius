import { required } from "./require-env";

// NEXT_PUBLIC_* values are inlined by Next at build time, which only works for
// literal property accesses. Never assemble one of these names from a variable.
//
// The site and the CMS are separate Docker projects, so there is no internal
// compose hostname that resolves from here. Server side reads and browser side
// image addresses both use this one public address.
export const cmsUrl = required("NEXT_PUBLIC_CMS_URL", process.env.NEXT_PUBLIC_CMS_URL);

// Runtime only, and absent at build time by design, so it is never `required`
// here. Read it through a function rather than at module scope so nothing can
// capture an empty value during the build. The callers check for it and fail
// loudly.
export function getPreviewToken(): string {
  return process.env.CMS_PREVIEW_TOKEN ?? "";
}

// The address of a file in Directus. Directus serves every uploaded file from
// /assets/<id>, and an id that does not exist answers 403 rather than 404.
export function assetUrl(fileId: string): string {
  return new URL(`assets/${fileId}`, cmsUrl.endsWith("/") ? cmsUrl : `${cmsUrl}/`).toString();
}
