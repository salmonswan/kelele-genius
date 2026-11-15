"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { confirmPasswordReset, signInWithEmailAndPassword, verifyPasswordResetCode } from "firebase/auth";
import { FirebaseError } from "firebase/app";
import { Eye, EyeOff, Loader2, XCircle } from "lucide-react";
import { auth } from "@/lib/firebase/client";
import { startSession } from "@/lib/auth/start-session";
import { AuthCard, DISPLAY_HEADING, PINK_BUTTON } from "./auth-card";

const INPUT =
  "w-full h-[53px] px-4 rounded-[10px] bg-transparent border border-[#ABABAB] text-[15px] tracking-[-0.03em] text-white placeholder:text-[#ABABAB]/70 focus:outline-none focus:border-[#FF2159] focus:border-[1.5px] transition-colors";

/**
 * Lets the holder of a reset link choose a new password. The code is
 * checked first, so a dead link says so before anyone types a password.
 * Once the password is saved the person is signed in with it.
 */
export function ResetPassword({ code }: { code: string }) {
  const router = useRouter();
  const check = useQuery({
    queryKey: ["reset-code", code],
    queryFn: () => verifyPasswordResetCode(auth, code),
    enabled: code.length > 0,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  if (check.error) console.error("[reset] the link was refused", check.error);

  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedButNotSignedIn, setSavedButNotSignedIn] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError("Password must be 6+ characters");
      return;
    }
    if (password !== again) {
      setError("The two passwords are not the same.");
      return;
    }
    setSaving(true);
    try {
      await confirmPasswordReset(auth, code, password);
    } catch (err) {
      console.error("[reset] new password refused", err);
      const why = err instanceof FirebaseError ? err.code : "";
      setError(
        why === "auth/weak-password"
          ? "Password must be 6+ characters"
          : why === "auth/expired-action-code" || why === "auth/invalid-action-code"
            ? "This link has expired or was already used. Ask for a new one from the sign-in screen."
            : "Your new password could not be saved. Please try again.",
      );
      setSaving(false);
      return;
    }
    try {
      const cred = await signInWithEmailAndPassword(auth, check.data ?? "", password);
      await startSession(cred.user);
      router.replace("/");
      router.refresh();
    } catch (err) {
      // The password is changed either way. Only the sign-in after it failed.
      console.error("[reset] password saved, sign in afterwards failed", err);
      setSavedButNotSignedIn(true);
      setSaving(false);
    }
  }

  const dead = code.length === 0 || !!check.error;

  return (
    <main className="min-h-screen flex items-center justify-center bg-kelele-dark py-8">
      <AuthCard width="max-w-[620px]">
        {dead ? (
          <>
            <XCircle size={36} className="mt-2 text-kelele-pink" />
            <h1 className={`mt-4 text-[26px] md:text-[31px] text-[#F3F3F3] ${DISPLAY_HEADING}`}>This link did not work</h1>
            <p className="mt-2 max-w-sm text-[15px] leading-tight tracking-[-0.03em] text-[#DEDEDE]">
              It has expired, or it was already used. You can ask for a new one from the sign-in screen.
            </p>
            <Link href="/login" className={`mt-6 h-[40px] px-6 text-[15px] ${PINK_BUTTON}`}>
              Go to sign in
            </Link>
          </>
        ) : check.isPending ? (
          <>
            <Loader2 size={36} className="mt-2 animate-spin text-kelele-pink" />
            <h1 className={`mt-4 text-[26px] text-[#F3F3F3] ${DISPLAY_HEADING}`}>Checking your link</h1>
          </>
        ) : savedButNotSignedIn ? (
          <>
            <h1 className={`mt-4 text-[26px] md:text-[31px] text-[#F3F3F3] ${DISPLAY_HEADING}`}>Your password is changed</h1>
            <p className="mt-2 max-w-sm text-[15px] leading-tight tracking-[-0.03em] text-[#DEDEDE]">
              We could not sign you in just now. Sign in with your new password.
            </p>
            <Link href="/login" className={`mt-6 h-[40px] px-6 text-[15px] ${PINK_BUTTON}`}>
              Go to sign in
            </Link>
          </>
        ) : (
          <>
            <h1 className={`mt-4 text-[26px] md:text-[31px] text-[#F3F3F3] ${DISPLAY_HEADING}`}>Choose a new password</h1>
            <p className="mt-1 max-w-sm text-[15px] leading-tight tracking-[-0.03em] text-[#DEDEDE]">
              For the account {check.data}.
            </p>
            <div className="mt-6 w-full max-w-[303px] text-left">
              {error && (
                <div role="alert" className="mb-4 px-3 py-2.5 rounded-lg bg-[#3a1424] border border-kelele-pink/60 text-sm text-white text-center">
                  {error}
                </div>
              )}
              <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3.5">
                {/* Lets a password manager save the new password against the right account. */}
                <input type="email" value={check.data ?? ""} autoComplete="username" readOnly hidden />
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="reset-password" className="text-[15px] font-bold text-[#DEDEDE]">
                    New password
                  </label>
                  <div className="relative">
                    <input
                      id="reset-password"
                      type={show ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="new-password"
                      autoFocus
                      className={INPUT}
                      style={{ paddingRight: 44 }}
                    />
                    <button
                      type="button"
                      onClick={() => setShow((v) => !v)}
                      className="absolute inset-y-0 right-1 flex items-center justify-center w-9 text-white/60 hover:text-white outline-none focus-visible:ring-2 focus-visible:ring-white rounded"
                      aria-label={show ? "Hide password" : "Show password"}
                    >
                      {show ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="reset-password-again" className="text-[15px] font-bold text-[#DEDEDE]">
                    Type it again
                  </label>
                  <input
                    id="reset-password-again"
                    type={show ? "text" : "password"}
                    value={again}
                    onChange={(e) => setAgain(e.target.value)}
                    autoComplete="new-password"
                    className={INPUT}
                  />
                </div>
                <button type="submit" disabled={saving} className={`mt-2 h-[40px] text-[15px] w-full ${PINK_BUTTON}`}>
                  {saving ? <Loader2 size={18} className="animate-spin" /> : "Save and sign in"}
                </button>
              </form>
            </div>
          </>
        )}
      </AuthCard>
    </main>
  );
}
