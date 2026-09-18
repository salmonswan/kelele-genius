"use client";

import { useState } from "react";
import Image from "next/image";
import { KeyRound, Loader2, X } from "lucide-react";
import { auth } from "@/lib/firebase/client";
import { formatInviteCode, normaliseInviteCode, INVITE_CODE_LENGTH } from "@/lib/invites/code";
import { REFUSAL_MESSAGES } from "@/lib/invites/decide";
import { FieldLabel } from "@/components/ui/field-label";
import { InviteOnlyNote } from "./invite-only-note";

interface Props {
  initialCode: string;
  contactEmail: string | null;
  onGranted: () => void;
  onClose: () => void;
}

export function InviteCodeStep({ initialCode, contactEmail, onGranted, onClose }: Props) {
  const [code, setCode] = useState(initialCode);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const normalised = normaliseInviteCode(code);
    if (normalised.length !== INVITE_CODE_LENGTH) {
      setError("An invite code has 8 letters and numbers, like KMX7-H4QP.");
      return;
    }
    setChecking(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        setError("Your session has expired. Sign in again.");
        return;
      }
      const res = await fetch("/api/invites/redeem", {
        method: "POST",
        headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ code: normalised }),
      });
      if (res.ok) {
        onGranted();
        return;
      }
      if (res.status === 429) {
        setError(REFUSAL_MESSAGES["rate-limited"]);
        return;
      }
      const data = await res.json().catch(() => ({}));
      console.error("[invites] redeem refused", res.status, data);
      const reason = data.reason as keyof typeof REFUSAL_MESSAGES | undefined;
      setError(
        reason && REFUSAL_MESSAGES[reason]
          ? REFUSAL_MESSAGES[reason]
          : typeof data.error === "string"
            ? data.error
            : "We could not check your code just now. Please try again.",
      );
    } catch (err) {
      console.error("[invites] redeem request failed", err);
      setError("We could not reach the server. Check your connection and try again.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="min-h-screen bg-kelele-gray-light flex flex-col">
      <header className="bg-white border-b border-kelele-gray-border">
        <div className="mx-auto max-w-[720px] flex items-center gap-3 px-6 h-14">
          <button
            type="button"
            onClick={onClose}
            className="p-2 -ml-2 rounded-md text-kelele-gray-mid hover:bg-kelele-gray-light"
            aria-label="Close"
          >
            <X size={20} />
          </button>
          <Image src="/brand/k-empower-pos.png" alt="Kelele" width={100} height={40} className="h-10 w-auto object-contain" />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6">
        <form onSubmit={submit} className="w-full max-w-[480px] bg-white rounded-3xl p-8 flex flex-col items-center text-center">
          <div className="w-16 h-16 rounded-2xl bg-kelele-pink-glow flex items-center justify-center">
            <KeyRound size={28} className="text-kelele-pink" />
          </div>
          <h1 className="mt-6 font-heading font-bold text-2xl text-kelele-dark">Enter your invite code</h1>
          <p className="mt-3 text-sm text-kelele-gray-mid leading-relaxed">
            You will find it in your invitation email.
          </p>

          <div className="mt-6 w-full text-left">
            <FieldLabel htmlFor="invite-code">Invite code</FieldLabel>
            <input
              id="invite-code"
              autoFocus
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onBlur={() => {
                const n = normaliseInviteCode(code);
                if (n.length === INVITE_CODE_LENGTH) setCode(formatInviteCode(n));
              }}
              placeholder="KMX7-H4QP"
              className="mt-1.5 w-full rounded-[10px] border border-kelele-gray-border px-3 py-3 text-center font-mono text-lg tracking-widest uppercase"
            />
          </div>

          {error && (
            <p role="alert" className="mt-3 w-full text-left text-[13px] text-kelele-red">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={checking}
            className="mt-6 w-full py-3.5 rounded-[10px] bg-kelele-pink text-white font-semibold text-sm hover:bg-kelele-pink-dark disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {checking && <Loader2 size={16} className="animate-spin" />}
            Continue
          </button>

          <div className="mt-6 w-full">
            <InviteOnlyNote contactEmail={contactEmail} />
          </div>
        </form>
      </main>
    </div>
  );
}
