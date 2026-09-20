// The name of the server session cookie, and the marker the client uses to
// tell the proxy that the cookie has outlived the browser's Firebase
// sign-in. Kept in a module of its own with no imports so that the proxy,
// the two API routes and a client component can all share one copy: three
// separate spellings of "__kelele_session" is one rename away from a sign-in
// that half works.
export const SESSION_COOKIE = "__kelele_session";
export const SIGNED_OUT_PARAM = "signedout";
