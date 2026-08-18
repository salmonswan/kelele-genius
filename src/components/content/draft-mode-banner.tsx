"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Without this, an editor who enabled preview has no indication that what they
// are reading is not what visitors see, and no way to get back out.
export function DraftModeBanner() {
  const pathname = usePathname();

  return (
    <div className="flex items-center justify-center gap-3 bg-kelele-dark px-4 py-2 text-center text-sm text-white">
      <span>You are viewing draft content, not the published site.</span>
      <Link
        href={`/api/draft-mode/disable?redirect=${encodeURIComponent(pathname)}`}
        className="font-semibold underline"
        prefetch={false}
      >
        Exit preview
      </Link>
    </div>
  );
}
