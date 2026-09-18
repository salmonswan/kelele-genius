/** The slice of a Firebase User this needs. Keeps the rollback testable. */
export interface DeletableUser {
  uid: string;
  delete: () => Promise<void>;
}

/**
 * Removes the Auth account signup just created, after the user document write
 * failed. Returns true when the account is gone and the person can sign up
 * again cleanly.
 *
 * Creating the Auth account and writing users/{uid} are two systems and not
 * one operation. Without this the person keeps an account with no user
 * document: they can sign in, get a session cookie, and land on a page that
 * spins for ever, while signing up again is refused because the address is
 * taken. Only an administrator can get them out.
 *
 * The uid comparison is the safety rail. This must only ever remove the
 * account this code path created, so if the signed-in account is somebody
 * else by the time we get here we leave it alone and report failure.
 */
export async function rollbackCreatedAccount(
  created: DeletableUser,
  signedInUid: string | undefined,
): Promise<boolean> {
  if (!signedInUid || signedInUid !== created.uid) return false;

  try {
    await created.delete();
    return true;
  } catch {
    return false;
  }
}
