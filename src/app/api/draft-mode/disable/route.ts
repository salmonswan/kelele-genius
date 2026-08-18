import { draftMode } from "next/headers";
import { redirect } from "next/navigation";

// Used only to detect whether a resolved URL stayed on the same origin. The
// value itself is never dereferenced; RFC 2606 reserves .invalid for exactly
// this kind of placeholder, so nothing will ever legitimately resolve here.
const PLACEHOLDER_ORIGIN = "http://redirect-guard.invalid";

function resolveRedirectTarget(requested: string | null): string {
  // Require an actual absolute path up front. This also rejects a bare
  // "evil.example" or a percent-encoded "%2f%2fevil.example", which would
  // otherwise resolve harmlessly relative to our own origin but are not the
  // shape a same-site redirect target should have.
  if (!requested || !requested.startsWith("/")) {
    return "/";
  }

  let resolved: URL;
  try {
    resolved = new URL(requested, PLACEHOLDER_ORIGIN);
  } catch {
    return "/";
  }

  // A leading "//" is browser-parsed as protocol-relative, and a leading "/\"
  // or "/\/" gets normalized to the same thing by the WHATWG URL parser for
  // http/https (backslash is a path separator for special schemes) before a
  // browser ever sees it. Both resolve off this origin, so comparing the
  // resolved origin against the placeholder catches every variant of that
  // trick in one place instead of enumerating prefixes one by one.
  if (resolved.origin !== PLACEHOLDER_ORIGIN) {
    return "/";
  }

  return resolved.pathname + resolved.search + resolved.hash;
}

export async function GET(request: Request) {
  const draft = await draftMode();
  draft.disable();

  const requested = new URL(request.url).searchParams.get("redirect");
  redirect(resolveRedirectTarget(requested));
}
