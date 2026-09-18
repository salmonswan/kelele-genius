"use client";

import type { User } from "firebase/auth";

/**
 * Starts the server session cookie for a freshly authenticated Firebase
 * user. Shared by FinderAuthCard's sign-in branch and createFinderAccount,
 * so both log the same way instead of drifting apart.
 *
 * A failure here is never fatal to the caller: by the time this runs, the
 * Firebase Auth account (and, for a new signup, its user document) already
 * exist, so the person is genuinely signed in either way. A missing
 * session cookie only means server components see them as signed out
 * until they sign in again; it does not need to block navigation or the
 * rest of a multi-step flow (such as redeeming an invite right after
 * signup). Both a thrown error and a non-2xx response are logged so the
 * gap stays traceable.
 */
export async function startSession(user: User): Promise<void> {
  try {
    const idToken = await user.getIdToken();
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    });
    if (!res.ok) {
      console.error("[auth] session cookie request refused", res.status, await res.text().catch(() => ""));
    }
  } catch (err) {
    console.error("[auth] session cookie request failed", err);
  }
}
