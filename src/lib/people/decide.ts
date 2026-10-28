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

/**
 * What the form showed when it opened, sent back with the save. Null when
 * the request does not say. The names are taken as they are, known or not:
 * this is compared with what is stored, and a stored list can hold a name
 * that is no longer a category.
 */
export function parseExpected(body: unknown): PowersChange | null {
  if (typeof body !== "object" || body === null) return null;
  const expected = (body as Record<string, unknown>).expected;
  if (typeof expected !== "object" || expected === null) return null;
  const { isAdmin, reviewCategories } = expected as Record<string, unknown>;
  if (typeof isAdmin !== "boolean" || !Array.isArray(reviewCategories)) return null;
  if (!reviewCategories.every((c) => typeof c === "string")) return null;
  return { isAdmin, reviewCategories: reviewCategories as string[] };
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && [...a].sort().join("\u0000") === [...b].sort().join("\u0000");
}

export function decidePowers(input: {
  callerUid: string;
  // Read inside the transaction. The route checked it once already, but
  // another admin may have removed the caller's power since then.
  callerIsAdmin: boolean;
  targetUid: string;
  target: { role: unknown; isAdmin: unknown; reviewCategories?: unknown } | null;
  // What the caller's form showed when it opened. A save sets both powers
  // whole, so if another admin changed the account in between, saving would
  // silently undo their change.
  expected?: PowersChange | null;
  // Every account that is an admin now, in the new form or the old one.
  adminUids: readonly string[];
  change: PowersChange;
}): Decision {
  const { callerUid, callerIsAdmin, targetUid, target, adminUids, change, expected } = input;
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
  if (expected) {
    const stored = Array.isArray(target.reviewCategories)
      ? target.reviewCategories.filter((c): c is string => typeof c === "string")
      : [];
    if ((target.isAdmin === true) !== expected.isAdmin || !sameSet(stored, expected.reviewCategories)) {
      return {
        ok: false,
        status: 409,
        error: "This account changed while you were editing. Reload and try again.",
      };
    }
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

/**
 * Splits a stored list into categories that still exist and ones that do
 * not. A discipline can be renamed or dropped after someone was given it,
 * and the server refuses a name it does not know, so the form must not
 * send one back.
 */
export function splitKnown(
  categories: readonly string[],
  known: readonly string[],
): { kept: string[]; dropped: string[] } {
  return {
    kept: categories.filter((c) => known.includes(c)),
    dropped: categories.filter((c) => !known.includes(c)),
  };
}

/**
 * Whether any reviewer could ever open an application with this stored main
 * skill. The rules match the stored name exactly, so a record saved under
 * an old or dropped name, or with none, is open to admins only.
 */
export function reviewerCanOpen(
  primarySkill: string,
  known: readonly string[],
): boolean {
  return known.includes(primarySkill);
}
