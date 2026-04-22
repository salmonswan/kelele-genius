export function resolveAssetUrl(url: string | null | undefined): string {
  if (!url) return "";
  if (url.startsWith("assets/images/")) {
    return "/" + url.slice("assets/images/".length);
  }
  return url;
}
