"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter, usePathname } from "next/navigation";
import { signOut } from "firebase/auth";
import { LogOut, Menu, Shield, UserRound } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { auth } from "@/lib/firebase/client";
import { useAuthStore, useCurrentUser } from "@/stores/auth";
import { toast } from "sonner";
import { markExplored, markTimedPromptDone } from "@/lib/visit";
import { useSignInPrompt } from "@/stores/sign-in-prompt";

export function TopNav() {
  const user = useCurrentUser();
  // Signed in to Firebase while the profile record is loading or missing.
  // Such a person must not be offered "Sign in", which would change nothing.
  const firebaseUser = useAuthStore((s) => s.firebaseUser);
  const profileLoading = useAuthStore((s) => s.loading);
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    // Remember the visit first: the person goes back to the gallery, not
    // the landing card, and the timed sign-in popup does not greet them.
    markExplored();
    markTimedPromptDone();
    // Drop the server cookie before signing out of Firebase. Signing out
    // first lets the dashboard's gate send them to the sign-in form, and
    // that page load would cancel this request.
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) console.error("[auth] sign out: logout answered", res.status);
    } catch (err) {
      console.error("[auth] sign out: could not reach the server", err);
      toast.error("Could not sign out fully. Check your connection and try again.");
      return;
    }
    useAuthStore.getState().setSigningOut(true);
    await signOut(auth);
    // A whole page load, so no gate on the page being left can redirect first.
    window.location.replace("/");
  }

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-kelele-gray-border">
      <div className="mx-auto max-w-[1200px] flex items-center px-4 h-[60px]">
        <Link href="/" className="flex items-center shrink-0">
          <Image
            src="/brand/genius-logo-url-pos.png"
            alt="Genius"
            width={500}
            height={120}
            className="h-12 w-auto object-contain"
            priority
          />
        </Link>

        <div className="flex-1" />

        <nav className="hidden md:flex items-center gap-1 mr-3">
          <NavLink href="/" active={pathname === "/"}>
            Gallery
          </NavLink>
          <NavLink href="/about" active={pathname?.startsWith("/about") ?? false}>
            About
          </NavLink>
          <NavLink href="/blog" active={pathname?.startsWith("/blog") ?? false}>
            Blog
          </NavLink>
        </nav>

        {user ? (
          <DropdownMenu>
            <DropdownMenuTrigger className="flex items-center gap-2 px-2 py-1.5 rounded-full hover:bg-kelele-gray-light transition-colors">
              <div className="w-9 h-9 rounded-full bg-kelele-pink text-white flex items-center justify-center font-semibold text-sm">
                {user.initials || "?"}
              </div>
              <span className="hidden sm:inline text-sm font-medium text-kelele-dark">
                {user.name}
              </span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              {/* Not /profile/{uid}: a profile page is keyed by the
                  record's id, not the account's, and answers 404 until
                  the profile is live. The dashboard holds the person's
                  profile, and links to its page once it is live. */}
              <DropdownMenuItem onClick={() => router.push("/dashboard")}>
                <UserRound size={16} />
                <span>My dashboard</span>
              </DropdownMenuItem>
              {(user.isReviewer || user.isAdmin) && (
                <DropdownMenuItem onClick={() => router.push("/admin")}>
                  <Shield size={16} />
                  <span>{user.isAdmin ? "Admin" : "Review"}</span>
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <PublicItems onGo={(href) => router.push(href)} />
              <DropdownMenuItem onClick={handleLogout}>
                <LogOut size={16} />
                <span>Sign out</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <>
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Menu"
                className="md:hidden mr-2 w-10 h-10 flex items-center justify-center rounded-full hover:bg-kelele-gray-light transition-colors"
              >
                <Menu size={20} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <PublicItems onGo={(href) => router.push(href)} last />
              </DropdownMenuContent>
            </DropdownMenu>
            {firebaseUser && profileLoading ? (
              <div aria-hidden className="w-9 h-9 rounded-full bg-kelele-gray-light animate-pulse" />
            ) : firebaseUser ? (
              <button
                type="button"
                onClick={handleLogout}
                className="px-4 py-2 rounded-[10px] bg-kelele-dark text-white font-semibold text-sm hover:bg-kelele-dark/90 transition-colors"
              >
                Sign out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => useSignInPrompt.getState().show("nav")}
                className="px-4 py-2 rounded-[10px] bg-kelele-dark text-white font-semibold text-sm hover:bg-kelele-dark/90 transition-colors"
              >
                Sign in
              </button>
            )}
          </>
        )}
      </div>
    </header>
  );
}

// The top bar's page links are hidden below md, so on a phone the menu is the
// only way to reach them. They are hidden again on a wider screen, where the
// bar shows them.
const PUBLIC_PAGES = [
  { href: "/", label: "Gallery" },
  { href: "/about", label: "About" },
  { href: "/blog", label: "Blog" },
];

function PublicItems({ onGo, last = false }: { onGo: (href: string) => void; last?: boolean }) {
  return (
    <>
      {PUBLIC_PAGES.map((page) => (
        <DropdownMenuItem key={page.href} className="md:hidden" onClick={() => onGo(page.href)}>
          {page.label}
        </DropdownMenuItem>
      ))}
      {!last && <DropdownMenuSeparator className="md:hidden" />}
    </>
  );
}

function NavLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={
        active
          ? "px-4 py-2 rounded-lg text-sm font-semibold text-kelele-dark bg-kelele-gray-light"
          : "px-4 py-2 rounded-lg text-sm font-medium text-kelele-gray-mid hover:bg-kelele-gray-light/60 transition-colors"
      }
    >
      {children}
    </Link>
  );
}
