"use client";

import { createUserWithEmailAndPassword, type User } from "firebase/auth";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { FirebaseError } from "firebase/app";
import { auth, db } from "@/lib/firebase/client";
import { rollbackCreatedAccount } from "@/lib/auth/rollback-signup";
import { authErrorMessage, FALLBACK_AUTH_ERROR } from "@/lib/auth/error-message";
import { startSession } from "@/lib/auth/start-session";
import { useAuthStore } from "@/stores/auth";
import { buildInitials } from "@/types/user";

export type CreateAccountResult =
  | { ok: true; user: User }
  | { ok: false; message: string };

/**
 * Creates a Firebase Auth account, writes its users/{uid} finder document,
 * and starts the session cookie. Shared by FinderAuthCard's sign-up and the
 * creator join screen, so the two never drift apart.
 *
 * Creating the Auth account and writing the user document are two systems,
 * not one operation. If the document write fails, the Auth account is
 * rolled back, so nobody is left holding an account with no user document:
 * signed in but stuck, and unable to sign up again because the address is
 * already taken.
 */
export async function createFinderAccount(
  name: string,
  email: string,
  password: string,
  // Only ever true: the caller must have shown the terms tick and had it
  // ticked. The time is stamped by the server, and the rules refuse a
  // users/{uid} document without it.
  acceptedTerms: true,
): Promise<CreateAccountResult> {
  if (acceptedTerms !== true) return { ok: false, message: "Accept the Terms and Conditions and Privacy Policy first." };
  const trimmedName = name.trim();
  const trimmedEmail = email.trim();

  let user: User;
  try {
    const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
    user = cred.user;
  } catch (err) {
    console.error("[auth] account creation failed", err);
    return {
      ok: false,
      message: err instanceof FirebaseError ? authErrorMessage(err.code) : FALLBACK_AUTH_ERROR,
    };
  }

  try {
    await setDoc(doc(db, "users", user.uid), {
      name: trimmedName,
      email: trimmedEmail,
      role: "finder",
      initials: buildInitials(trimmedName),
      bookmarks: [],
      createdAt: serverTimestamp(),
      termsAcceptedAt: serverTimestamp(),
    });
  } catch (writeErr) {
    const rolledBack = await rollbackCreatedAccount(user, auth.currentUser?.uid);
    console.error("[signup] user document write failed", writeErr);
    return {
      ok: false,
      message: rolledBack
        ? "We could not create your account. Nothing was saved, so please try again."
        : "We could not finish creating your account. Please contact support before trying again.",
    };
  }

  // A guest who signs up gets a real account, not a guest one riding on top
  // of it. Without this, useCurrentUser() keeps returning guestUser (isGuest
  // stays true across the sign-up), so isSignedIn never becomes true for
  // this new account: on /apply, that leaves the join screen showing the
  // wizard's own form as if nobody had signed up, even after the invite
  // code has already been spent.
  useAuthStore.getState().setGuest(false);

  await startSession(user);

  return { ok: true, user };
}
