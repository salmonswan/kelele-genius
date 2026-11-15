"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { signInWithEmailAndPassword } from "firebase/auth";
import { FirebaseError } from "firebase/app";
import { auth } from "@/lib/firebase/client";
import { createFinderAccount } from "@/lib/auth/create-account";
import { startSession } from "@/lib/auth/start-session";
import { authErrorMessage, FALLBACK_AUTH_ERROR } from "@/lib/auth/error-message";
import { useAuthStore } from "@/stores/auth";
import { AuthCard, AuthSmallPrint, DISPLAY_HEADING, LINK_BUTTON, PINK_BUTTON } from "./auth-card";
import { TermsTick, TERMS_REFUSAL } from "./terms-tick";
import { ForgotPassword } from "./forgot-password";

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
  const [forgot, setForgot] = useState(false);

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
      setError(TERMS_REFUSAL);
      return;
    }

    setLoading(true);
    try {
      if (isLogin) {
        const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
        await startSession(cred.user);
      } else {
        const result = await createFinderAccount(name, trimmedEmail, password, true);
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
      : "Creating a free account lets you access all details of creators and save your favourites.";

  if (isLogin && forgot) {
    return (
      <AuthCard onBack={() => setForgot(false)} width="max-w-[620px]">
        <ForgotPassword initialEmail={email.trim()} onDone={() => setForgot(false)} />
      </AuthCard>
    );
  }

  return (
    <AuthCard onBack={onBack} width="max-w-[620px]">
      {isLogin ? (
        <h1 className={`mt-4 text-[26px] md:text-[31px] text-[#F3F3F3] ${DISPLAY_HEADING}`}>Welcome back</h1>
      ) : (
        <h1 className="sr-only">Create an account</h1>
      )}
      <p className={`${isLogin ? "mt-1" : "mt-10"} max-w-sm text-[15px] leading-tight tracking-[-0.03em] text-[#DEDEDE]`}>{intro}</p>

      <div className="mt-6 w-full max-w-[303px] text-left">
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

          <Field id="auth-email" label="E mail">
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
                placeholder="IAmGenius"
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

          {isLogin && (
            <div className="-mt-1.5 text-right text-[13px] tracking-[-0.03em]">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setForgot(true);
                }}
                className={LINK_BUTTON}
              >
                Forgot password?
              </button>
            </div>
          )}

          {!isLogin && (
            <TermsTick id="auth-terms" checked={agreed} onChange={setAgreed} tone="dark" />
          )}

          <button type="submit" disabled={loading} className={`mt-2 h-[40px] text-[15px] w-full ${PINK_BUTTON}`}>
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
              className="h-[40px] rounded-full bg-white text-kelele-dark text-[15px] font-medium tracking-[-0.03em] hover:bg-white/90 outline-none focus-visible:ring-2 focus-visible:ring-kelele-pink focus-visible:ring-offset-2 focus-visible:ring-offset-[#1a162e] transition-colors"
            >
              Continue as Guest
            </button>
          )}

          <div className="mt-2 flex items-center justify-center gap-1 text-[15px] tracking-[-0.03em] text-white">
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
      <label htmlFor={id} className="text-[15px] font-bold text-[#DEDEDE]">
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
      className="w-full h-[53px] px-4 rounded-[10px] bg-transparent border border-[#ABABAB] text-[15px] tracking-[-0.03em] text-white placeholder:text-[#ABABAB]/70 focus:outline-none focus:border-[#FF2159] focus:border-[1.5px] transition-colors"
      style={pr ? { paddingRight: pr } : undefined}
    />
  );
}
