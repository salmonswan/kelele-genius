import { NextResponse, type NextRequest } from "next/server";
import { resolveRedirectTarget } from "@/lib/redirect-target";
import { SESSION_COOKIE, SIGNED_OUT_PARAM } from "@/lib/auth/session-cookie";
import { NOINDEX_HEADER, noindexValue } from "@/lib/seo/noindex";

// Next 16 "proxy" convention (the renamed middleware). Owns the coming-soon
// gate plus session-cookie route redirects. The /coming-soon landing + waitlist
// form live at app/coming-soon. The comingSoonMode flag is build-time (inlined),
// matching the Flutter comingSoonMode const — toggling it requires a rebuild.
const AUTH_ROUTES = ["/login", "/signup"];
const PROTECTED_ROUTES = ["/admin", "/dashboard"];
const comingSoonMode = process.env.NEXT_PUBLIC_COMING_SOON === "true";

export function proxy(req: NextRequest) {
  return mark(decide(req));
}

// Staging is kept out of search results here because nothing in front of the
// app does it any more. Every branch below returns through this one function,
// including the redirects, so a new branch cannot forget the header.
function mark(res: NextResponse): NextResponse {
  const value = noindexValue(process.env);
  if (value) res.headers.set(NOINDEX_HEADER, value);
  return res;
}

function decide(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasSession = req.cookies.has(SESSION_COOKIE);

  if (comingSoonMode && pathname !== "/coming-soon") {
    return NextResponse.redirect(new URL("/coming-soon", req.url));
  }

  // The cookie can outlive the browser's Firebase sign-in: the token expires,
  // another tab signs out, site data is cleared, or the logout request is
  // dropped. The branch below only knows the cookie exists, so on its own it
  // sends a signed-out person from /login back into the app, and AuthGate
  // sends them straight back to /login. That is the endless spinner.
  //
  // Only the browser knows Firebase is signed out, so it says so with this
  // marker. Two things follow, and the second matters as much as the first:
  // drop the cookie we can no longer stand behind, and let the login screen
  // render whatever happens. Answering here rather than with another redirect
  // is what makes a loop impossible, even if the browser ignores the deletion.
  if (AUTH_ROUTES.includes(pathname) && req.nextUrl.searchParams.has(SIGNED_OUT_PARAM)) {
    const res = NextResponse.next();
    if (hasSession) res.cookies.delete(SESSION_COOKIE);
    return res;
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
