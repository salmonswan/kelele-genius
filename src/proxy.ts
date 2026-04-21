import { NextResponse, type NextRequest } from "next/server";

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
    return NextResponse.redirect(new URL("/", req.url));
  }

  if (
    !hasSession &&
    PROTECTED_ROUTES.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  ) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|images|brand).*)"],
};
