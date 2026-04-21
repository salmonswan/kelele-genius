"use client";

import { Bookmark } from "lucide-react";
import { useBookmarks } from "@/hooks/use-bookmarks";

export function BookmarkButton({
  creatorId,
  size = "md",
  onClickStopPropagation = false,
}: {
  creatorId: string;
  size?: "sm" | "md";
  onClickStopPropagation?: boolean;
}) {
  const { isBookmarked, toggle } = useBookmarks();
  const active = isBookmarked(creatorId);

  const iconSize = size === "sm" ? 14 : 18;
  const box = size === "sm" ? "w-7 h-7" : "w-9 h-9";

  return (
    <button
      type="button"
      onClick={(e) => {
        if (onClickStopPropagation) {
          e.preventDefault();
          e.stopPropagation();
        }
        toggle(creatorId);
      }}
      aria-pressed={active}
      aria-label={active ? "Remove bookmark" : "Bookmark"}
      className={
        `${box} flex items-center justify-center rounded-full transition-colors ` +
        (active
          ? "bg-kelele-pink text-white"
          : "bg-white/90 backdrop-blur-sm text-kelele-dark border border-kelele-gray-border hover:border-kelele-pink-light")
      }
    >
      <Bookmark
        size={iconSize}
        className={active ? "fill-white" : ""}
      />
    </button>
  );
}
