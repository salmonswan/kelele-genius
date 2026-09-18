import { NextResponse, type NextRequest } from "next/server";
import { resolveRedirectTarget } from "@/lib/redirect-target";

// Next 16 "proxy" convention (the renamed middleware). Owns the coming-soon
// gate plus session-cookie route redirects. The /coming-soon landing + waitlist
// form live at app/coming-soon. The comingSoonMode flag is build-time (inlined),
// matching the Flutter comingSoonMode const — toggling it requires a rebuild.
const SESSION_COOKIE = "__kelele_session";
const AUTH_ROUTES = ["/login", "/signup"];
const PROTECTED_ROUTES = ["/admin", "/dashboard"];
const comingSoonMode = process.env.NEXT_PUBLIC_COMING_SOON === "true";

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasSession = req.cookies.has(SESSION_COOKIE);

  if (comingSoonMode && pathname !== "/coming-soon") {
    return NextResponse.redirect(new URL("/coming-soon", req.url));
  }

  if (hasSession && AUTH_ROUTES.includes(pathname)) {
    // A cookie holder never sees /login or /signup render, so the page-level
    // redirect(next) there never runs. Send them where next actually points,
    // or the code in an invite link is lost for anyone whose Firebase client
    // state is signed out but whose cookie is still set.
    const next = resolveRedirectTarget(req.nextUrl.searchParams.get("next"));
    return NextResponse.redirect(new URL(next, req.url));
  }

  if (
    !hasSession &&
    PROTECTED_ROUTES.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  ) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  return NextResponse.next();
}

// `studio` is excluded on purpose. The coming-soon gate redirects every
// unmatched path, and without this exclusion editors are bounced out of the
// CMS with no way back in. The studio is gated by Sanity's own login.
export const config = {
  matcher: [
    "/((?!api|studio|_next/static|_next/image|favicon.ico|images|brand|profiles|portfolio).*)",
  ],
};
