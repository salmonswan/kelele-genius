"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { createFinderAccount } from "@/lib/auth/create-account";
import { formatInviteCode, normaliseInviteCode, INVITE_CODE_LENGTH } from "@/lib/invites/code";
import { REFUSAL_MESSAGES } from "@/lib/invites/decide";
import { FieldLabel, inputClass as fieldClass } from "./form-primitives";
import { InviteOnlyNote } from "./invite-only-note";
import { TermsTick, TERMS_REFUSAL } from "@/components/auth/terms-tick";
import { EMAIL_MESSAGE, isEmail } from "@/lib/apply/schema";

interface Props {
  initialCode: string;
  contactEmail: string | null;
  onGranted: (uid: string) => void;
  onBusyChange: (busy: boolean) => void;
  // Called whenever the flow ends with an account but no grant, carrying
  // the code as typed, so the code-only screen the wizard falls back to
  // opens with it already filled in instead of empty (or reset to
  // whatever ?code= originally held).
  onCodeAbandoned: (code: string) => void;
  onClose?: () => void;
}

// Reasons redeemInvite/decideRedeem hand back for a code that is
// definitively no longer usable, as opposed to a request that simply
// failed to reach or complete on the server. Only these get the brief's
// "ask the person who invited you for a new one" wording; anything else
// (a 5xx, a 401, a dropped connection) says the code's state is unknown
// rather than blaming the code itself.
const CODE_IS_DEAD: ReadonlySet<string> = new Set(["used", "cancelled", "expired"]);

// The same label and box style as the application steps that follow.
const inputClass = fieldClass() + " w-full";

// One screen for a signed-out invited creator: the code and a new account
// together, instead of an account first and the code afterward. See
// apply-screen.ts for how the wizard keeps this screen on show for the
// whole time an account is being created and its code redeemed.
export function JoinAsCreator({
  initialCode,
  contactEmail,
  onGranted,
  onBusyChange,
  onCodeAbandoned,
  onClose,
}: Props) {
  const router = useRouter();
  const [code, setCode] = useState(initialCode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalisedForLink = normaliseInviteCode(code);
  const signInNext = normalisedForLink
    ? `/apply?code=${formatInviteCode(normalisedForLink)}`
    : "/apply";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const normalisedCode = normaliseInviteCode(code);
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (normalisedCode.length !== INVITE_CODE_LENGTH) {
      setError("An invite code has 8 letters and numbers, like KMX7-H4QP.");
      return;
    }
    if (!trimmedName) {
      setError("Enter your name.");
      return;
    }
    if (!trimmedEmail) {
      setError("Enter your email address.");
      return;
    }
    if (!isEmail(trimmedEmail)) {
      setError(EMAIL_MESSAGE);
      return;
    }
    if (password.length < 6) {
      setError("Password must be 6+ characters.");
      return;
    }
    if (!agreed) {
      setError(TERMS_REFUSAL);
      return;
    }

    setSubmitting(true);
    // Tracks whether the Auth account (and its user document) exist yet.
    // Once true, a failure is never "no account was made": the account is
    // real, and the person needs to know that rather than see a plain
    // network-error line on a screen about to be replaced by the code-only
    // retry screen.
    let accountCreated = false;
    try {
      const checkRes = await fetch("/api/invites/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: normalisedCode }),
      });
      if (!checkRes.ok) {
        if (checkRes.status === 429) {
          setError(REFUSAL_MESSAGES["rate-limited"]);
          return;
        }
        const data = await checkRes.json().catch(() => ({}));
        console.error("[invites] check refused", checkRes.status, data);
        const reason = data.reason as keyof typeof REFUSAL_MESSAGES | undefined;
        setError(
          reason && REFUSAL_MESSAGES[reason]
            ? REFUSAL_MESSAGES[reason]
            : "We could not check your code just now. Please try again.",
        );
        return;
      }

      // The account is about to exist. Report busy now, before that
      // happens, so the wizard's own grant check never gets a chance to
      // show the code-only screen while the redeem call below still runs.
      onBusyChange(true);
      const created = await createFinderAccount(trimmedName, trimmedEmail, password, true);
      if (!created.ok) {
        onBusyChange(false);
        setError(created.message);
        return;
      }
      accountCreated = true;

      const idToken = await created.user.getIdToken();
      const redeemRes = await fetch("/api/invites/redeem", {
        method: "POST",
        headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ code: normalisedCode }),
      });
      if (redeemRes.ok) {
        onGranted(created.user.uid);
        return;
      }

      // The account exists either way from here on, so every remaining
      // outcome hands the typed code back to the wizard's code-only screen
      // rather than leaving it to reset to whatever ?code= first held.
      onBusyChange(false);
      onCodeAbandoned(formatInviteCode(normalisedCode));
      if (redeemRes.status === 429) {
        // The account exists by now, and the plain "too many tries" line
        // would leave the person thinking nothing was made.
        toast.error(
          "Your account was created, but there were too many tries. Wait a minute, then enter your code below.",
        );
        return;
      }
      const data = await redeemRes.json().catch(() => ({}));
      console.error("[invites] redeem refused after signup", redeemRes.status, data);
      const reason = data.reason as string | undefined;
      toast.error(
        reason && CODE_IS_DEAD.has(reason)
          ? "Your account was created, but that code can no longer be used. Ask the person who invited you for a new one."
          : "Your account was created, but we could not check your code just now. Enter it again below.",
      );
    } catch (err) {
      console.error("[invites] join flow failed", err);
      onBusyChange(false);
      if (accountCreated) {
        onCodeAbandoned(formatInviteCode(normalisedCode));
        toast.error(
          "Your account was created, but we could not check your code just now. Enter it again below.",
        );
      } else {
        setError("We could not reach the server. Check your connection and try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-white border-b border-kelele-gray-border">
        <div className="mx-auto max-w-[720px] flex items-center gap-3 px-6 h-14">
          <button
            type="button"
            onClick={() => (onClose ? onClose() : router.push("/login"))}
            className="p-2 -ml-2 rounded-md text-kelele-gray-mid hover:bg-kelele-gray-light"
            aria-label="Close"
          >
            <X size={20} />
          </button>
          <Image
            src="/brand/genius-logo-url-pos.png"
            alt="Genius"
            width={500}
            height={120}
            className="h-10 w-auto object-contain"
          />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6">
        <form
          noValidate
          onSubmit={handleSubmit}
          className="w-full max-w-[480px] bg-white rounded-3xl p-8 flex flex-col items-center text-center"
        >
          <div className="w-16 h-16 rounded-2xl bg-kelele-pink-glow flex items-center justify-center">
            <KeyRound size={28} className="text-kelele-pink" />
          </div>
          <h1 className="mt-6 font-heading font-bold text-2xl text-kelele-dark">
            Join as a creator
          </h1>
          <p className="mt-3 text-sm text-kelele-gray-mid leading-relaxed">
            Enter your invite code and set up your account in one step.
          </p>

          <div className="mt-6 w-full text-left flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <FieldLabel htmlFor="join-code">Invite code</FieldLabel>
              <input
                id="join-code"
                autoFocus
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onBlur={() => {
                  const n = normaliseInviteCode(code);
                  if (n.length === INVITE_CODE_LENGTH) setCode(formatInviteCode(n));
                }}
                placeholder="KMX7-H4QP"
                className={`${inputClass} text-center font-mono tracking-widest uppercase`}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <FieldLabel htmlFor="join-name">Full name</FieldLabel>
              <input
                id="join-name"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className={inputClass}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <FieldLabel htmlFor="join-email">Email</FieldLabel>
              <input
                id="join-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={inputClass}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <FieldLabel htmlFor="join-password">Password</FieldLabel>
              <div className="relative">
                <input
                  id="join-password"
                  type={showPass ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  className={`${inputClass} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute inset-y-0 right-2 flex items-center justify-center w-9 text-kelele-gray-mid hover:text-kelele-dark"
                  aria-label={showPass ? "Hide password" : "Show password"}
                >
                  {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <TermsTick id="join-terms" checked={agreed} onChange={setAgreed} tone="light" />
          </div>

          {error && (
            <p role="alert" className="mt-4 w-full text-left text-[13px] text-kelele-red">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-6 w-full py-3.5 rounded-[10px] bg-kelele-pink text-white font-semibold text-sm hover:bg-kelele-pink-dark disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {submitting && <Loader2 size={16} className="animate-spin" />}
            Continue to application
          </button>

          <div className="mt-4 flex items-center justify-center gap-1 text-[13px] text-kelele-gray-mid">
            <span>Already have an account?</span>
            <Link
              href={`/login?next=${encodeURIComponent(signInNext)}`}
              className="text-kelele-pink font-semibold hover:underline"
            >
              Sign in
            </Link>
          </div>

          <div className="mt-6 w-full">
            <InviteOnlyNote contactEmail={contactEmail} />
          </div>
        </form>
      </main>
    </div>
  );
}
