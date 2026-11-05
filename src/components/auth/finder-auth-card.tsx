"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { signInWithEmailAndPassword } from "firebase/auth";
import { FirebaseError } from "firebase/app";
import { auth } from "@/lib/firebase/client";
import { createFinderAccount } from "@/lib/auth/create-account";
import { startSession } from "@/lib/auth/start-session";
import { authErrorMessage, FALLBACK_AUTH_ERROR } from "@/lib/auth/error-message";
import { useAuthStore } from "@/stores/auth";
import { AuthCard, AuthSmallPrint, LINK_BUTTON, PINK_BUTTON } from "./auth-card";

interface Props {
  mode: "login" | "signup";
  next?: string;
  onBack: () => void;
  onToggleMode: () => void;
}

export function FinderAuthCard({ mode, next = "/", onBack, onToggleMode }: Props) {
  const router = useRouter();
  const setGuest = useAuthStore((s) => s.setGuest);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);

  const isLogin = mode === "login";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Fill in all fields");
      return;
    }
    if (password.length < 6) {
      setError("Password must be 6+ characters");
      return;
    }
    if (!isLogin && !name.trim()) {
      setError("Enter your name");
      return;
    }
    if (!isLogin && !agreed) {
      setError("Tick the box to accept the Terms and Conditions and Privacy Policy");
      return;
    }

    setLoading(true);
    try {
      if (isLogin) {
        const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
        await startSession(cred.user);
      } else {
        const result = await createFinderAccount(name, trimmedEmail, password);
        if (!result.ok) {
          setError(result.message);
          return;
        }
      }
      // next was already cleaned by resolveRedirectTarget on the server, so
      // no second check is needed here.
      router.replace(next);
      router.refresh();
    } catch (err) {
      // Never the raw text. Firebase phrases its failures as
      // "Firebase: Error (auth/invalid-credential)." which tells a visitor
      // nothing about what to do next.
      console.error("[auth] sign in or signup failed", err);
      setError(
        err instanceof FirebaseError
          ? authErrorMessage(err.code)
          : FALLBACK_AUTH_ERROR,
      );
    } finally {
      setLoading(false);
    }
  }

  function handleGuest() {
    setGuest(true);
    router.replace("/");
  }

  const intro = isLogin
    ? "Sign in to see all details of creators and save your favourites."
    : next.startsWith("/apply")
      ? "Create an account to start your creator application."
      : "Create a free account lets you access all details of creators and save your favourites.";

  return (
    <AuthCard onBack={onBack}>
      {isLogin ? (
        <h1 className="mt-4 font-heading font-bold text-[26px] md:text-[30px]">Welcome back</h1>
      ) : (
        <h1 className="sr-only">Create an account</h1>
      )}
      <p className={`${isLogin ? "mt-1" : "mt-10"} max-w-sm text-[13px] text-white/80`}>{intro}</p>

      <div className="mt-6 w-full max-w-[320px] text-left">
        {error && (
          <div role="alert" className="mb-4 px-3 py-2.5 rounded-lg bg-[#3a1424] border border-kelele-pink/60 text-sm text-white text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3.5">
          {!isLogin && (
            <Field id="auth-name" label="Full Name">
              <FieldInput
                id="auth-name"
                value={name}
                onChange={(v) => setName(v)}
                placeholder="Emma Genius"
                autoComplete="name"
              />
            </Field>
          )}

          <Field id="auth-email" label="Email">
            <FieldInput
              id="auth-email"
              type="email"
              value={email}
              onChange={(v) => setEmail(v)}
              placeholder="you@example.com"
              autoComplete="email"
            />
          </Field>

          <Field id="auth-password" label="Password">
            <div className="relative">
              <FieldInput
                id="auth-password"
                type={showPass ? "text" : "password"}
                value={password}
                onChange={(v) => setPassword(v)}
                placeholder="Min. 6 characters"
                autoComplete={isLogin ? "current-password" : "new-password"}
                pr={44}
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute inset-y-0 right-1 flex items-center justify-center w-9 text-white/60 hover:text-white outline-none focus-visible:ring-2 focus-visible:ring-white rounded"
                aria-label={showPass ? "Hide password" : "Show password"}
              >
                {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </Field>

          {!isLogin && (
            <label className="flex items-start gap-2.5 text-[12px] leading-snug text-white/80">
              <input
                id="auth-terms"
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5 w-4 h-4 shrink-0 accent-kelele-pink"
              />
              <span>
                I agree to the{" "}
                <Link href="/terms" className="underline hover:text-white">Terms and Conditions</Link>{" "}
                and{" "}
                <Link href="/privacy" className="underline hover:text-white">Privacy Policy</Link>
              </span>
            </label>
          )}

          <button type="submit" disabled={loading} className={`mt-2 py-2.5 text-sm w-full ${PINK_BUTTON}`}>
            {loading ? (
              <Loader2 size={18} className="animate-spin" />
            ) : isLogin ? (
              "Sign In"
            ) : (
              "Create Account"
            )}
          </button>

          {isLogin && (
            <button
              type="button"
              onClick={handleGuest}
              className="py-2.5 rounded-full bg-white text-kelele-dark text-sm font-semibold hover:bg-white/90 outline-none focus-visible:ring-2 focus-visible:ring-kelele-pink focus-visible:ring-offset-2 focus-visible:ring-offset-[#1a162e] transition-colors"
            >
              Continue as Guest
            </button>
          )}

          <div className="mt-2 flex items-center justify-center gap-1 text-[13px] text-white/75">
            <span>{isLogin ? "No Account?" : "Have an account?"}</span>
            <button
              type="button"
              onClick={() => {
                setError(null);
                onToggleMode();
              }}
              className={LINK_BUTTON}
            >
              {isLogin ? "Sign Up" : "Sign In"}
            </button>
          </div>
        </form>
      </div>

      {isLogin && <AuthSmallPrint />}
    </AuthCard>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold text-white">
        {label}
      </label>
      {children}
    </div>
  );
}

interface FieldInputProps {
  id: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  autoComplete?: string;
  pr?: number;
}

function FieldInput({
  id,
  value,
  onChange,
  placeholder,
  type = "text",
  autoComplete,
  pr,
}: FieldInputProps) {
  return (
    <input
      id={id}
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      autoComplete={autoComplete}
      className="w-full px-4 py-2.5 rounded-[10px] bg-white/5 border border-white/40 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-kelele-pink focus:border-[1.5px] transition-colors"
      style={pr ? { paddingRight: pr } : undefined}
    />
  );
}
