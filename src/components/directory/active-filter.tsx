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
    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-kelele-pink/40 text-sm font-medium text-kelele-pink">
      {label}
      <button
        type="button"
        onClick={onRemove}
        className="hover:bg-kelele-pink-glow rounded-full p-0.5"
        aria-label={`Remove ${label}`}
      >
        <X size={12} />
      </button>
    </span>
  );
}
