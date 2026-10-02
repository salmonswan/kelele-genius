/**
 * Decides whether one admin may change another account's powers.
 *
 * Pure on purpose: no Firebase import, so it is unit tested without an env
 * file. The caller (server.ts) does the reads and the write inside one
 * transaction, and passes in what it read.
 */
export interface PowersChange {
  isAdmin: boolean;
  reviewCategories: string[];
}

export type Decision =
  | { ok: true; change: PowersChange }
  | { ok: false; status: 400 | 403 | 404 | 409; error: string };

/**
 * Reads the request body. Null means it is not usable. Both powers are
 * always sent together, so a save can never set one and forget the other.
 * The result is in the order of `known`, with repeats removed.
 */
export function parsePowers(
  body: unknown,
  known: readonly string[],
): PowersChange | null {
  if (typeof body !== "object" || body === null) return null;
  const { isAdmin, reviewCategories } = body as Record<string, unknown>;
  if (typeof isAdmin !== "boolean") return null;
  if (!Array.isArray(reviewCategories)) return null;
  for (const c of reviewCategories) {
    if (typeof c !== "string" || !known.includes(c)) return null;
  }
  return {
    isAdmin,
    reviewCategories: known.filter((k) => reviewCategories.includes(k)),
  };
}

export function decidePowers(input: {
  callerUid: string;
  // Read inside the transaction. The route checked it once already, but
  // another admin may have removed the caller's power since then.
  callerIsAdmin: boolean;
  targetUid: string;
  target: { role: unknown; isAdmin: unknown } | null;
  // Every account that is an admin now, in the new form or the old one.
  adminUids: readonly string[];
  change: PowersChange;
}): Decision {
  const { callerUid, callerIsAdmin, targetUid, target, adminUids, change } = input;
  if (!callerIsAdmin) {
    return { ok: false, status: 403, error: "Only admins can do this." };
  }
  if (target === null) {
    return { ok: false, status: 404, error: "That account no longer exists." };
  }
  // Turning isAdmin off on an old record would do nothing: the old role
  // would still count. So the screen never edits one.
  if (target.role === "admin") {
    return {
      ok: false,
      status: 409,
      error: "This account uses the old admin record. Run the permission migration first.",
    };
  }
  if (callerUid === targetUid && !change.isAdmin) {
    return {
      ok: false,
      status: 409,
      error: "You cannot remove your own admin power. Ask another admin.",
    };
  }
  const after = new Set(adminUids);
  if (change.isAdmin) after.add(targetUid);
  else after.delete(targetUid);
  if (after.size === 0) {
    return {
      ok: false,
      status: 409,
      error: "This is the last admin. Make someone else an admin first.",
    };
  }
  return { ok: true, change };
}
