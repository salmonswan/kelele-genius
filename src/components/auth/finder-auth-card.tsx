"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowLeft, ChevronRight, Eye, EyeOff, Loader2 } from "lucide-react";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
} from "firebase/auth";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { FirebaseError } from "firebase/app";
import { auth, db } from "@/lib/firebase/client";
import { rollbackCreatedAccount } from "@/lib/auth/rollback-signup";
import { authErrorMessage, FALLBACK_AUTH_ERROR } from "@/lib/auth/error-message";
import { useAuthStore } from "@/stores/auth";
import { buildInitials } from "@/types/user";
import { FieldLabel } from "@/components/ui/field-label";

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

    setLoading(true);
    try {
      if (isLogin) {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
      } else {
        const trimmedName = name.trim();
        const cred = await createUserWithEmailAndPassword(
          auth,
          trimmedEmail,
          password,
        );
        try {
          await setDoc(doc(db, "users", cred.user.uid), {
            name: trimmedName,
            email: trimmedEmail,
            role: "finder",
            initials: buildInitials(trimmedName),
            bookmarks: [],
            createdAt: serverTimestamp(),
          });
        } catch (writeErr) {
          // The Auth account already exists at this point, so leaving it
          // behind strands the person: they can sign in but have no user
          // document, and signing up again is refused.
          const rolledBack = await rollbackCreatedAccount(
            cred.user,
            auth.currentUser?.uid,
          );
          console.error("[signup] user document write failed", writeErr);
          setError(
            rolledBack
              ? "We could not create your account. Nothing was saved, so please try again."
              : "We could not finish creating your account. Please contact support before trying again.",
          );
          return;
        }
      }

      const idToken = await auth.currentUser?.getIdToken();
      if (idToken) {
        await fetch("/api/auth/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken }),
        });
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

  return (
    <div
      className="w-full max-w-[800px] mx-6 bg-white rounded-3xl px-7 md:px-12 py-9"
      style={{ boxShadow: "0 30px 60px -20px rgba(0,0,0,0.15)" }}
    >
      <div className="flex items-center">
        <button
          type="button"
          onClick={onBack}
          className="p-2 rounded-md bg-kelele-gray-light hover:bg-kelele-gray-border transition-colors"
          aria-label="Back"
        >
          <ArrowLeft size={18} />
        </button>
        <div className="flex-1 flex justify-center">
          <Image
            src="/brand/k-empower-pos.png"
            alt="Kelele"
            width={140}
            height={48}
            className="h-12 w-auto object-contain"
          />
        </div>
        <div className="w-[34px]" />
      </div>

      <h1 className="mt-7 text-center font-heading font-bold text-[22px] text-kelele-dark">
        {isLogin ? "Log in, friend." : "Join the collective."}
      </h1>
      <p className="mt-1.5 text-center text-[13px] text-kelele-gray-mid">
        {isLogin
          ? "Welcome back! Enter your details."
          : next.startsWith("/apply")
            ? "Create an account to start your creator application."
            : "Create a free account to hire talent."}
      </p>

      <div className="mt-6 mx-auto max-w-[400px]">
        <button
          type="button"
          onClick={handleGuest}
          className="w-full flex items-center gap-2.5 p-3.5 rounded-[10px] border bg-[#F0F7FF] border-[#CCE0FF] hover:bg-[#E5F0FF] transition-colors text-left"
        >
          <Eye size={20} className="text-[#2B7CE9] shrink-0" />
          <div className="flex-1">
            <div className="text-[13px] font-semibold text-[#2B7CE9]">
              Browse as Guest
            </div>
            <div className="text-[13px] text-kelele-gray-mid">
              Explore profiles with limited details
            </div>
          </div>
          <ChevronRight size={14} className="text-[#2B7CE9] shrink-0" />
        </button>

        <div className="mt-5 flex items-center gap-3">
          <div className="flex-1 h-px bg-kelele-gray-border" />
          <span className="text-[13px] text-kelele-gray-mid">
            or sign in for full access
          </span>
          <div className="flex-1 h-px bg-kelele-gray-border" />
        </div>

        {error && (
          <div className="mt-5 px-3 py-2.5 rounded-lg bg-[#FFF0F0] border border-[#FFD4D4] text-sm text-[#CC0000] text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-3.5">
          {!isLogin && (
            <div className="flex flex-col gap-1.5">
              <FieldLabel>Full Name</FieldLabel>
              <FieldInput
                value={name}
                onChange={(v) => setName(v)}
                placeholder="Your name"
                autoComplete="name"
              />
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <FieldLabel>Email</FieldLabel>
            <FieldInput
              type="email"
              value={email}
              onChange={(v) => setEmail(v)}
              placeholder="you@example.com"
              autoComplete="email"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <FieldLabel>Password</FieldLabel>
            <div className="relative">
              <FieldInput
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
                className="absolute inset-y-0 right-2 flex items-center justify-center w-9 text-kelele-gray-mid hover:text-kelele-dark"
                aria-label={showPass ? "Hide password" : "Show password"}
              >
                {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 py-3.5 rounded-[10px] bg-kelele-pink text-white font-semibold text-sm hover:bg-kelele-pink-dark transition-colors disabled:opacity-60 flex items-center justify-center"
          >
            {loading ? (
              <Loader2 size={18} className="animate-spin" />
            ) : isLogin ? (
              "Sign In"
            ) : (
              "Create Account"
            )}
          </button>

          <div className="mt-2 flex items-center justify-center gap-1 text-[13px] text-kelele-gray-mid">
            <span>{isLogin ? "No account?" : "Have an account?"}</span>
            <button
              type="button"
              onClick={() => {
                setError(null);
                onToggleMode();
              }}
              className="text-kelele-pink font-semibold hover:underline"
            >
              {isLogin ? "Sign up" : "Sign in"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface FieldInputProps {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  autoComplete?: string;
  pr?: number;
}

function FieldInput({
  value,
  onChange,
  placeholder,
  type = "text",
  autoComplete,
  pr,
}: FieldInputProps) {
  return (
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      autoComplete={autoComplete}
      className="w-full px-4 py-3.5 rounded-[10px] bg-kelele-gray-light border border-kelele-gray-border text-sm placeholder:text-kelele-gray-mid focus:outline-none focus:border-kelele-pink focus:border-[1.5px] transition-colors"
      style={pr ? { paddingRight: pr } : undefined}
    />
  );
}
