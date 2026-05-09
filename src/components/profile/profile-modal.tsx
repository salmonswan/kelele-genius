"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";

interface Props {
  children: React.ReactNode;
}

export function ProfileModal({ children }: Props) {
  const router = useRouter();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") router.back();
    }
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [router]);

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center">
      <button
        type="button"
        aria-label="Close"
        onClick={() => router.back()}
        className="absolute inset-0 bg-black/50"
      />
      <div className="relative w-full max-w-[896px] my-0 bg-kelele-gray-light shadow-[0_24px_60px_-12px_rgba(0,0,0,0.45)] overflow-y-auto">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Close profile"
          className="sticky top-3 ml-auto mr-3 z-10 w-9 h-9 flex items-center justify-center rounded-full bg-white/90 hover:bg-white text-kelele-dark shadow-sm backdrop-blur-sm"
        >
          <X size={18} />
        </button>
        {children}
      </div>
    </div>
  );
}
