import { describe, expect, it } from "vitest";
import { decidePowers, parseExpected, parsePowers, reviewerCanOpen, splitKnown } from "./decide";

const KNOWN = ["Photographer", "Illustrator", "Writer"];

describe("parsePowers", () => {
  it("accepts a switch and known categories", () => {
    expect(parsePowers({ isAdmin: false, reviewCategories: ["Writer", "Photographer"] }, KNOWN))
      .toEqual({ isAdmin: false, reviewCategories: ["Photographer", "Writer"] });
  });

  it("removes repeats and keeps the list's own order", () => {
    expect(parsePowers({ isAdmin: true, reviewCategories: ["Writer", "Writer"] }, KNOWN))
      .toEqual({ isAdmin: true, reviewCategories: ["Writer"] });
  });

  it("accepts an empty list", () => {
    expect(parsePowers({ isAdmin: false, reviewCategories: [] }, KNOWN))
      .toEqual({ isAdmin: false, reviewCategories: [] });
  });

  it("refuses a category that is not in the list", () => {
    expect(parsePowers({ isAdmin: false, reviewCategories: ["Juggler"] }, KNOWN)).toBeNull();
  });

  it("refuses a body with a missing or wrong field", () => {
    expect(parsePowers({ reviewCategories: [] }, KNOWN)).toBeNull();
    expect(parsePowers({ isAdmin: "yes", reviewCategories: [] }, KNOWN)).toBeNull();
    expect(parsePowers({ isAdmin: true, reviewCategories: "Writer" }, KNOWN)).toBeNull();
    expect(parsePowers({ isAdmin: true, reviewCategories: [3] }, KNOWN)).toBeNull();
    expect(parsePowers(null, KNOWN)).toBeNull();
  });
});

describe("decidePowers", () => {
  const plain = { role: "creative", isAdmin: false };
  const admin = { role: "finder", isAdmin: true };

  it("lets an admin make someone a reviewer", () => {
    const change = { isAdmin: false, reviewCategories: ["Photographer"] };
    expect(decidePowers({
      callerUid: "a", callerIsAdmin: true, targetUid: "b", target: plain, adminUids: ["a"], change,
    })).toEqual({ ok: true, change });
  });

  it("lets an admin make someone an admin", () => {
    const change = { isAdmin: true, reviewCategories: [] };
    expect(decidePowers({
      callerUid: "a", callerIsAdmin: true, targetUid: "b", target: plain, adminUids: ["a"], change,
    })).toEqual({ ok: true, change });
  });

  it("lets an admin remove another admin when one remains", () => {
    const change = { isAdmin: false, reviewCategories: [] };
    expect(decidePowers({
      callerUid: "a", callerIsAdmin: true, targetUid: "b", target: admin, adminUids: ["a", "b"], change,
    })).toEqual({ ok: true, change });
  });

  it("lets an admin change their own categories", () => {
    const change = { isAdmin: true, reviewCategories: ["Writer"] };
    expect(decidePowers({
      callerUid: "a", callerIsAdmin: true, targetUid: "a", target: admin, adminUids: ["a"], change,
    })).toEqual({ ok: true, change });
  });

  it("refuses a caller who is no longer an admin", () => {
    // The route checked the caller before the transaction began. Another
    // admin removed their power in between.
    const d = decidePowers({
      callerUid: "a", callerIsAdmin: false, targetUid: "b", target: admin,
      adminUids: ["b", "c"], change: { isAdmin: false, reviewCategories: [] },
    });
    expect(d).toEqual({ ok: false, status: 403, error: "Only admins can do this." });
  });

  it("refuses an account that does not exist", () => {
    const d = decidePowers({
      callerUid: "a", callerIsAdmin: true, targetUid: "b", target: null, adminUids: ["a"],
      change: { isAdmin: false, reviewCategories: [] },
    });
    expect(d).toEqual({ ok: false, status: 404, error: "That account no longer exists." });
  });

  it("refuses removing your own admin power", () => {
    const d = decidePowers({
      callerUid: "a", callerIsAdmin: true, targetUid: "a", target: admin, adminUids: ["a", "b"],
      change: { isAdmin: false, reviewCategories: [] },
    });
    expect(d).toEqual({
      ok: false, status: 409,
      error: "You cannot remove your own admin power. Ask another admin.",
    });
  });

  it("refuses a change that leaves no admin", () => {
    // The caller's own record lost its power a moment ago, in another
    // request, so the target is the only admin left.
    const d = decidePowers({
      callerUid: "a", callerIsAdmin: true, targetUid: "b", target: admin, adminUids: ["b"],
      change: { isAdmin: false, reviewCategories: [] },
    });
    expect(d).toEqual({
      ok: false, status: 409,
      error: "This is the last admin. Make someone else an admin first.",
    });
  });

  it("refuses a record that still uses the old admin role", () => {
    const d = decidePowers({
      callerUid: "a", callerIsAdmin: true, targetUid: "b", target: { role: "admin", isAdmin: undefined },
      adminUids: ["a", "b"], change: { isAdmin: false, reviewCategories: [] },
    });
    expect(d).toEqual({
      ok: false, status: 409,
      error: "This account uses the old admin record. Run the permission migration first.",
    });
  });
});

describe("decidePowers, when someone else changed the account meanwhile", () => {
  const target = { role: "creative", isAdmin: false, reviewCategories: ["Photographer", "Illustrator"] };
  const change = { isAdmin: true, reviewCategories: ["Photographer"] };
  const base = { callerUid: "a", callerIsAdmin: true, targetUid: "b", adminUids: ["a"], change };

  it("saves when the account is still as the form showed it", () => {
    const d = decidePowers({ ...base, target, expected: { isAdmin: false, reviewCategories: ["Illustrator", "Photographer"] } });
    expect(d.ok).toBe(true);
  });

  it("refuses when another admin added a category since the form opened", () => {
    // The form opened when they held Photographer only. Saving would
    // silently remove the Illustrator someone else just gave them.
    const d = decidePowers({ ...base, target, expected: { isAdmin: false, reviewCategories: ["Photographer"] } });
    expect(d).toEqual({ ok: false, status: 409, error: "This account changed while you were editing. Reload and try again." });
  });

  it("refuses when another admin changed the admin switch since", () => {
    const d = decidePowers({
      ...base, target: { ...target, isAdmin: true },
      expected: { isAdmin: false, reviewCategories: ["Photographer", "Illustrator"] },
    });
    expect(d).toMatchObject({ ok: false, status: 409 });
  });

  it("still saves a request that says nothing about what it expected", () => {
    expect(decidePowers({ ...base, target }).ok).toBe(true);
  });
});

describe("parseExpected", () => {
  it("reads what the form started from, whatever the category names", () => {
    // A stored name that is no longer a category is still what the form saw.
    expect(parseExpected({ expected: { isAdmin: false, reviewCategories: ["Scenography"] } }))
      .toEqual({ isAdmin: false, reviewCategories: ["Scenography"] });
  });

  it("is null when the request says nothing usable", () => {
    expect(parseExpected({})).toBeNull();
    expect(parseExpected({ expected: { isAdmin: "no", reviewCategories: [] } })).toBeNull();
    expect(parseExpected({ expected: { isAdmin: true, reviewCategories: [1] } })).toBeNull();
    expect(parseExpected(null)).toBeNull();
  });
});

describe("splitKnown", () => {
  it("keeps current categories and names the ones that are gone", () => {
    expect(splitKnown(["Writer", "Scenography", "Photographer"], KNOWN)).toEqual({
      kept: ["Writer", "Photographer"],
      dropped: ["Scenography"],
    });
  });

  it("drops nothing from a list of current categories", () => {
    expect(splitKnown(["Photographer"], KNOWN)).toEqual({ kept: ["Photographer"], dropped: [] });
    expect(splitKnown([], KNOWN)).toEqual({ kept: [], dropped: [] });
  });
});

describe("reviewerCanOpen", () => {
  it("is true for a current category", () => {
    expect(reviewerCanOpen("Photographer", KNOWN)).toBe(true);
  });

  it("is false for an old name, a dropped name and no name", () => {
    expect(reviewerCanOpen("Photography", KNOWN)).toBe(false);
    expect(reviewerCanOpen("Scenography", KNOWN)).toBe(false);
    expect(reviewerCanOpen("", KNOWN)).toBe(false);
  });
});
