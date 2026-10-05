"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { useDialogFocus } from "@/lib/ui/use-dialog-focus";

interface Props {
  children: React.ReactNode;
  // Given when the window was opened by a button on the same page. Left
  // out, closing goes back a page, which is right for the /profile route.
  onClose?: () => void;
}

export function ProfileModal({ children, onClose }: Props) {
  const router = useRouter();
  const close = onClose ?? (() => router.back());
  const panel = useRef<HTMLDivElement>(null);
  useDialogFocus(panel);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center">
      <button
        type="button"
        aria-label="Close"
        onClick={close}
        className="absolute inset-0 bg-black/50"
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label="Profile"
        tabIndex={-1}
        className="relative w-full max-w-[896px] my-0 bg-kelele-gray-light outline-none shadow-[0_24px_60px_-12px_rgba(0,0,0,0.45)] overflow-y-auto"
      >
        <button
          type="button"
          onClick={close}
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
