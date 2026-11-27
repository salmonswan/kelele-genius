"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { SIGNED_OUT_PARAM } from "@/lib/auth/session-cookie";
import { useAuthStore, useCurrentUser } from "@/stores/auth";

// Kept in sync with proxy.ts, which already leaves /profile out of
// PROTECTED_ROUTES: creator profiles are the public gallery, not an
// authenticated area. With the gate applied, the route returned 200 for
// creators the server had already decided to reject with 404, meaning the
// status was committed before notFound() could take effect. Once a response
// starts streaming, the HTTP status is already sent and a later notFound()
// cannot change it. The exact trigger for streaming on this route was not
// pinned down, so a future maintainer should not assume this pattern applies
// everywhere a Client Component wraps a Server Component. Skipping the gate
// for this prefix keeps the routing consistent: proxy.ts treats /profile as
// public, so this gate should too, while /admin and /dashboard stay protected.
const PUBLIC_PREFIXES = ["/profile"];

// The homepage is the open gallery, so "/" (exactly) is public too. Its own
// HomeGate decides what to show a signed-out visitor.
export function isPublicPath(pathname: string): boolean {
  if (pathname === "/") return true;
  return PUBLIC_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const loading = useAuthStore((s) => s.loading);
  const user = useCurrentUser();
  // Signing out from the top bar goes to "/" with a whole page load. Do not
  // race it with a redirect to the sign-in form.
  const signingOut = useAuthStore((s) => s.signingOut);
  const isPublic = isPublicPath(pathname);
  const sent = useRef(false);

  useEffect(() => {
    if (isPublic || loading || user || signingOut || sent.current) return;
    sent.current = true;

    // The marker tells proxy.ts that this browser's Firebase sign-in is gone,
    // so a session cookie that outlived it gets dropped instead of sending us
    // back here. Without it, a stale cookie makes these two halves bounce a
    // person between the app and the login screen for ever.
    const target = new URL("/login", window.location.origin);
    target.searchParams.set(SIGNED_OUT_PARAM, "1");
    // Read the current address from the browser rather than useSearchParams,
    // which would need a Suspense boundary around this whole layout.
    const here = window.location.pathname + window.location.search;
    if (here !== "/") target.searchParams.set("next", here);

    // A whole page load rather than router.replace: the proxy has to see this
    // request the way it sees one typed into the address bar, and a client
    // this confused is better thrown away than carried across.
    window.location.replace(target.toString());
  }, [isPublic, loading, user, signingOut]);

  if (!isPublic && (loading || !user)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="h-8 w-8 border-2 border-kelele-pink border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return <>{children}</>;
}
