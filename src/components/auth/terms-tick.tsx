"use client";

import Link from "next/link";

export const TERMS_REFUSAL = "Tick the box to accept the Terms and Conditions and Privacy Policy.";

// Every place an account is made asks for this tick, and the account's
// users/{uid} document records when it was given (termsAcceptedAt, stamped
// with the server's time; firestore.rules refuses an account without it).
export function TermsTick({
  id,
  checked,
  onChange,
  tone,
}: {
  id: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  tone: "dark" | "light";
}) {
  const text = tone === "dark" ? "text-[#DEDEDE]" : "text-kelele-gray-mid";
  const link = tone === "dark" ? "underline hover:text-white" : "underline text-kelele-dark hover:text-kelele-pink";
  return (
    <label htmlFor={id} className={`flex items-start gap-2.5 text-[12px] leading-snug text-left ${text}`}>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 w-4 h-4 shrink-0 accent-kelele-pink"
      />
      <span>
        I agree to the{" "}
        <Link href="/terms" target="_blank" className={link}>
          Terms and Conditions
        </Link>{" "}
        and{" "}
        <Link href="/privacy" target="_blank" className={link}>
          Privacy Policy
        </Link>
      </span>
    </label>
  );
}
