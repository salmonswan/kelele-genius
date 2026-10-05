"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { applyActionCode } from "firebase/auth";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { auth } from "@/lib/firebase/client";

/**
 * Confirms an email address from the one-time code in the link. It works
 * whether or not the person is signed in on this device: the code alone
 * says whose address it is.
 */
export function ConfirmAddress({ code }: { code: string }) {
  const result = useQuery({
    queryKey: ["confirm-address", code],
    queryFn: async () => {
      await applyActionCode(auth, code);
      // If they are signed in here, pick the mark up straight away so the
      // application form in this browser sees it.
      await auth.currentUser?.reload().catch(() => {});
      return true;
    },
    enabled: code.length > 0,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  if (result.error) console.error("[confirm] the link was refused", result.error);

  const failed = code.length === 0 || !!result.error;

  return (
    <main className="min-h-screen flex items-center justify-center bg-kelele-gray-light px-6">
      <div className="w-full max-w-[440px] rounded-2xl bg-white border border-kelele-gray-border p-8 text-center">
        {failed ? (
          <>
            <XCircle size={36} className="mx-auto text-kelele-red" />
            <h1 className="mt-4 font-heading font-bold text-xl text-kelele-dark">This link did not work</h1>
            <p className="mt-2 text-sm text-kelele-gray-mid">
              It has expired, or it was already used. If your address is already confirmed, you can carry on. If not,
              ask for a new link from your application.
            </p>
          </>
        ) : result.isPending ? (
          <>
            <Loader2 size={36} className="mx-auto animate-spin text-kelele-pink" />
            <h1 className="mt-4 font-heading font-bold text-xl text-kelele-dark">Confirming your email address</h1>
          </>
        ) : (
          <>
            <CheckCircle2 size={36} className="mx-auto text-kelele-green" />
            <h1 className="mt-4 font-heading font-bold text-xl text-kelele-dark">Your email address is confirmed</h1>
            <p className="mt-2 text-sm text-kelele-gray-mid">
              Thank you. You can go back to your application and submit it.
            </p>
          </>
        )}
        {!result.isPending || failed ? (
          <Link
            href="/apply"
            className="mt-6 inline-flex items-center justify-center px-5 py-2.5 rounded-[10px] bg-kelele-pink text-white text-sm font-semibold hover:bg-kelele-pink-dark"
          >
            Go to my application
          </Link>
        ) : null}
      </div>
    </main>
  );
}
