export type GrantState = "checking" | "granted" | "needed" | "error";

export interface GrantRecord {
  uid: string | null;
  state: GrantState;
}

// The grant check result is tagged with the uid it was checked for. Firebase
// syncs auth across tabs, so a tab can go from account A to account B
// without remounting, and a result tagged for A must never be read as B's
// answer. A uid mismatch always reads back as "checking".
export function currentGrantState(grant: GrantRecord, uid: string | null): GrantState {
  return grant.uid === uid ? grant.state : "checking";
}

export type ApplyScreen =
  | "auth-loading"
  | "sign-in-required"
  | "join"
  | "grant-check-failed"
  | "existing-check-failed"
  | "invite-code"
  | "submitted"
  | "form";

export interface ApplyScreenInput {
  authLoading: boolean;
  isSignedIn: boolean;
  editMode: boolean;
  skipGrantCheck: boolean;
  joining: boolean;
  grantState: GrantState;
  submitted: boolean;
  // A new application waits until the account is known to have none yet.
  // "checking" while that lookup runs, "failed" if it could not be made.
  existing?: "checking" | "none" | "failed";
}

// The one place that decides which of the wizard's screens is on show. The
// "no flicker" rule (the code-only screen must never appear while a new
// account is mid-creation) is a fact about this function, checked by
// apply-screen.test.ts, rather than something to eyeball in a browser.
//
// "joining" is checked before "authLoading" on purpose. The auth store
// flips to loading the instant the new account signs in, well before the
// join screen's own redeem call finishes, and well before the account's
// users/{uid} document has even been written. If authLoading were checked
// first, the join screen would unmount into a bare spinner right in the
// middle of its own submit, taking its typed fields, its submitting flag
// and any error it is about to show down with it. Once the join screen has
// reported busy, it must stay up until it reports success or shows an
// error, no matter what the auth store is doing underneath it.
export function resolveApplyScreen(input: ApplyScreenInput): ApplyScreen {
  const { authLoading, isSignedIn, editMode, skipGrantCheck, joining, grantState, submitted } = input;
  const existing = input.existing ?? "none";
  if (!editMode && joining) return "join";
  if (authLoading) return "auth-loading";
  if (!isSignedIn && editMode) return "sign-in-required";
  if (!editMode && !isSignedIn) return "join";
  // An account that already applied is given its own application to edit
  // (ApplyWizard does that), so a blank form must not show before the
  // lookup has answered. Submitting it would make a second application.
  if (!editMode && existing === "checking") return "auth-loading";
  if (!editMode && existing === "failed") return "existing-check-failed";
  if (!skipGrantCheck && grantState === "checking") return "auth-loading";
  if (!skipGrantCheck && grantState === "error") return "grant-check-failed";
  if (!skipGrantCheck && grantState === "needed") return "invite-code";
  if (submitted) return "submitted";
  return "form";
}
