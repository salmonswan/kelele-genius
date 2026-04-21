"use client";

import { X } from "lucide-react";

export function ActiveFilter({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => void;
}) {
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-kelele-pink-glow text-sm font-medium text-kelele-pink">
      {label}
      <button
        type="button"
        onClick={onRemove}
        className="hover:bg-white/40 rounded-full p-0.5"
        aria-label={`Remove ${label}`}
      >
        <X size={12} />
      </button>
    </span>
  );
}
