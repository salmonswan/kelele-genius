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
}

// The one place that decides which of the wizard's screens is on show. The
// "no flicker" rule (the code-only screen must never appear while a new
// account is mid-creation) is a fact about this function, checked by
// apply-screen.test.ts, rather than something to eyeball in a browser.
export function resolveApplyScreen(input: ApplyScreenInput): ApplyScreen {
  const { authLoading, isSignedIn, editMode, skipGrantCheck, joining, grantState, submitted } = input;
  if (authLoading) return "auth-loading";
  if (!isSignedIn && editMode) return "sign-in-required";
  if (!editMode && (!isSignedIn || joining)) return "join";
  if (!skipGrantCheck && grantState === "checking") return "auth-loading";
  if (!skipGrantCheck && grantState === "error") return "grant-check-failed";
  if (!skipGrantCheck && grantState === "needed") return "invite-code";
  if (submitted) return "submitted";
  return "form";
}
