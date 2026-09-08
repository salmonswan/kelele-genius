"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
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

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const loading = useAuthStore((s) => s.loading);
  const user = useCurrentUser();
  const isPublic = isPublicPath(pathname);

  useEffect(() => {
    if (!isPublic && !loading && !user) {
      router.replace("/login");
    }
  }, [isPublic, loading, user, router]);

  if (!isPublic && (loading || !user)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="h-8 w-8 border-2 border-kelele-pink border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return <>{children}</>;
}
