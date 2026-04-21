"use client";

import Link from "next/link";
import Image from "next/image";
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { useAuthStore, useCurrentUser } from "@/stores/auth";

export default function Home() {
  const user = useCurrentUser();
  const loading = useAuthStore((s) => s.loading);
  const setGuest = useAuthStore((s) => s.setGuest);

  async function handleLogout() {
    if (user?.isGuest) {
      setGuest(false);
    } else {
      await signOut(auth);
      await fetch("/api/auth/logout", { method: "POST" });
    }
    window.location.href = "/login";
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-12 bg-kelele-gray-light">
      <Image
        src="/brand/k-empower-pos.png"
        alt="Kelele"
        width={240}
        height={80}
        className="h-20 w-auto object-contain"
      />

      <div className="mt-10 w-full max-w-md bg-white rounded-3xl p-8 shadow-lg">
        <h1 className="font-heading font-bold text-2xl text-kelele-dark">
          Directory (placeholder)
        </h1>
        <p className="mt-2 text-sm text-kelele-gray-mid">
          The full creator directory is coming in the next phase.
        </p>

        <div className="mt-6 p-4 rounded-lg bg-kelele-gray-light">
          {loading && !user ? (
            <p className="text-sm text-kelele-gray-mid">Loading…</p>
          ) : user ? (
            <>
              <div className="text-xs font-semibold tracking-widest text-kelele-gray-mid uppercase">
                Signed in as
              </div>
              <div className="mt-1 text-base font-semibold text-kelele-dark">
                {user.name || "—"}{" "}
                {user.isGuest && (
                  <span className="text-kelele-gray-mid">(guest)</span>
                )}
              </div>
              <div className="text-sm text-kelele-gray-mid">
                {user.email || "no email"} · role: {user.role}
              </div>
            </>
          ) : (
            <Link
              href="/login"
              className="text-sm text-kelele-pink font-semibold hover:underline"
            >
              Go to login →
            </Link>
          )}
        </div>

        {user && (
          <button
            type="button"
            onClick={handleLogout}
            className="mt-5 w-full py-3 rounded-[10px] bg-kelele-pink text-white font-semibold text-sm hover:bg-kelele-pink-dark transition-colors"
          >
            {user.isGuest ? "Exit Guest Mode" : "Sign Out"}
          </button>
        )}
      </div>
    </div>
  );
}
