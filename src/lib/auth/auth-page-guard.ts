import { cookies } from "next/headers";
import { SESSION_COOKIE, SIGNED_OUT_PARAM } from "./session-cookie";

/**
 * Whether someone arriving at /login or /signup should be sent on to `next`
 * rather than shown the form. Holding the session cookie normally means they
 * are signed in already, so the form would only be in their way.
 *
 * The exception is the marker AuthGate adds when the browser's Firebase
 * sign-in has gone: the cookie outlived it, proxy.ts is clearing it on this
 * same response, and sending them back into the app is exactly what made the
 * two halves bounce a signed-out person back and forth for ever. Shared by
 * both auth pages so the two cannot drift apart.
 */
export async function shouldSkipAuthScreen(
  params: Record<string, string | string[] | undefined>,
): Promise<boolean> {
  if (params[SIGNED_OUT_PARAM] !== undefined) return false;
  const store = await cookies();
  return store.has(SESSION_COOKIE);
}
