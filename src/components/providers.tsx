"use client";

import { useEffect, useState } from "react";
import {
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth";
import { Toaster } from "@/components/ui/sonner";
import { SignInPopup } from "@/components/auth/sign-in-popup";
import { TimedSignInPrompt } from "@/components/auth/timed-sign-in-prompt";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, refetchOnWindowFocus: false },
        },
      }),
  );

  const initAuth = useAuthStore((s) => s.init);
  useEffect(() => {
    initAuth();
  }, [initAuth]);

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <SignInPopup />
      <TimedSignInPrompt />
      <Toaster position="top-center" richColors />
    </QueryClientProvider>
  );
}
