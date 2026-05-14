"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore, useCurrentUser } from "@/stores/auth";

export function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const loading = useAuthStore((s) => s.loading);
  const user = useCurrentUser();

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="h-8 w-8 border-2 border-kelele-pink border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return <>{children}</>;
}
