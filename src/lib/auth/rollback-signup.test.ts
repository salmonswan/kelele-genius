import { describe, expect, it, vi } from "vitest";
import { rollbackCreatedAccount, type DeletableUser } from "./rollback-signup";

function user(del: () => Promise<void>): DeletableUser {
  return { uid: "new-uid", delete: del };
}

describe("rollbackCreatedAccount", () => {
  it("deletes the account it just created", async () => {
    const del = vi.fn(async () => {});

    await expect(rollbackCreatedAccount(user(del), "new-uid")).resolves.toBe(true);
    expect(del).toHaveBeenCalledTimes(1);
  });

  it("refuses to delete when somebody else is signed in", async () => {
    const del = vi.fn(async () => {});

    await expect(rollbackCreatedAccount(user(del), "other-uid")).resolves.toBe(false);
    expect(del).not.toHaveBeenCalled();
  });

  it("refuses to delete when nobody is signed in", async () => {
    const del = vi.fn(async () => {});

    await expect(rollbackCreatedAccount(user(del), undefined)).resolves.toBe(false);
    expect(del).not.toHaveBeenCalled();
  });

  it("reports failure instead of throwing when the delete itself fails", async () => {
    const del = vi.fn(async () => {
      throw new Error("network down");
    });

    await expect(rollbackCreatedAccount(user(del), "new-uid")).resolves.toBe(false);
    expect(del).toHaveBeenCalledTimes(1);
  });
});
