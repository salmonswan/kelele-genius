"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { DISPLAY_HEADING, LINK_BUTTON, PINK_BUTTON } from "./auth-card";

const SENT =
  "If an account uses this address, we have sent it a link to choose a new password. The link works for an hour. If nothing arrives in a few minutes, check your spam folder.";

/**
 * Asks for an email address and sends a reset link to it. The answer is
 * the same whether or not an account uses that address, on purpose.
 */
export function ForgotPassword({ initialEmail, onDone }: { initialEmail: string; onDone: () => void }) {
  const [email, setEmail] = useState(initialEmail);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError("Enter a valid email address.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        console.error("[reset] request refused", res.status, body);
        setError(typeof body.error === "string" ? body.error : "We could not send a link just now. Please try again.");
        return;
      }
      setSent(true);
    } catch (err) {
      console.error("[reset] request failed", err);
      setError("We could not reach the server. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <h1 className={`mt-4 text-[26px] md:text-[31px] text-[#F3F3F3] ${DISPLAY_HEADING}`}>Forgot your password?</h1>
      <p className="mt-1 max-w-sm text-[15px] leading-tight tracking-[-0.03em] text-[#DEDEDE]">
        {sent ? SENT : "Enter the email address you sign in with. We will send you a link to choose a new password."}
      </p>

      <div className="mt-6 w-full max-w-[303px] text-left">
        {error && (
          <div role="alert" className="mb-4 px-3 py-2.5 rounded-lg bg-[#3a1424] border border-kelele-pink/60 text-sm text-white text-center">
            {error}
          </div>
        )}

        {!sent && (
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="reset-email" className="text-[15px] font-bold text-[#DEDEDE]">
                E mail
              </label>
              <input
                id="reset-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                autoFocus
                className="w-full h-[53px] px-4 rounded-[10px] bg-transparent border border-[#ABABAB] text-[15px] tracking-[-0.03em] text-white placeholder:text-[#ABABAB]/70 focus:outline-none focus:border-[#FF2159] focus:border-[1.5px] transition-colors"
              />
            </div>
            <button type="submit" disabled={loading} className={`mt-2 h-[40px] text-[15px] w-full ${PINK_BUTTON}`}>
              {loading ? <Loader2 size={18} className="animate-spin" /> : "Send me a link"}
            </button>
          </form>
        )}

        <div className="mt-4 flex items-center justify-center text-[15px] tracking-[-0.03em]">
          <button type="button" onClick={onDone} className={LINK_BUTTON}>
            Back to sign in
          </button>
        </div>
      </div>
    </>
  );
}
