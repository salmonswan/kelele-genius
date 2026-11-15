export const FALLBACK_AUTH_ERROR =
  "Something went wrong. Please try again in a moment.";

const WRONG_CREDENTIALS =
  "That email and password do not match. Check both and try again, or use Forgot password.";

// Firebase changed which code it returns for a bad email or password across
// versions, and returns a generic one when email enumeration protection is on,
// so all four are mapped to the same sentence.
const MESSAGES: Record<string, string> = {
  "auth/invalid-credential": WRONG_CREDENTIALS,
  "auth/invalid-login-credentials": WRONG_CREDENTIALS,
  "auth/wrong-password": WRONG_CREDENTIALS,
  "auth/user-not-found": WRONG_CREDENTIALS,
  "auth/email-already-in-use":
    "That email address already has an account. Sign in instead.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/missing-email": "Enter a valid email address.",
  "auth/weak-password": "Password must be 6+ characters",
  "auth/missing-password": "Fill in all fields",
  "auth/too-many-requests":
    "Too many attempts. Wait a few minutes and try again.",
  "auth/network-request-failed":
    "Could not reach the server. Check your connection and try again.",
  "auth/user-disabled": "This account has been turned off. Contact support.",
  "auth/operation-not-allowed":
    "Signing in with an email address is turned off. Contact support.",
};

/**
 * Turns a Firebase auth error code into a sentence a person can act on.
 *
 * The raw message reads "Firebase: Error (auth/invalid-credential)." Anything
 * unmapped gets the fallback rather than that string, so a code we have not
 * seen still reads as English instead of leaking our stack to the visitor.
 */
export function authErrorMessage(code: string | undefined): string {
  if (!code) return FALLBACK_AUTH_ERROR;
  return MESSAGES[code] ?? FALLBACK_AUTH_ERROR;
}
