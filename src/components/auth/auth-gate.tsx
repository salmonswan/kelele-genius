"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore, useCurrentUser } from "@/stores/auth";

// Kept in sync with proxy.ts, which already leaves /profile out of
// PROTECTED_ROUTES: creator profiles are the public gallery, not an
// authenticated area. Gating them here too was never just a UX nuisance for
// a logged out visitor: a Client Component that withholds an async Server
// Component child on its first render forces Next to stream the response,
// and once streaming starts the HTTP status is locked to 200 even when the
// page underneath calls notFound(). That silently turned every rejected or
// unpublished creator's profile into a 200 response. Skipping the gate for
// this prefix keeps admin/dashboard exactly as protected as before while
// letting the profile route's real 404 reach the wire.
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
