import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

// A small stand-in for Firestore. It records what the transaction read and
// wrote, so the tests can tell a read made inside the transaction from one
// made outside it.
type Row = Record<string, unknown>;
const state: { rows: Record<string, Row>; reads: string[]; updates: [string, Row][] } = {
  rows: {},
  reads: [],
  updates: [],
};

vi.mock("@/lib/firebase/admin", () => {
  const users = {
    doc: (id: string) => ({ kind: "doc", id }),
    where: (field: string, _op: string, value: unknown) => ({ kind: "query", field, value }),
    get: async () => ({
      docs: Object.entries(state.rows).map(([id, data]) => ({ id, data: () => data })),
    }),
  };
  const tx = {
    get: async (ref: { kind: string; id?: string; field?: string; value?: unknown }) => {
      if (ref.kind === "doc") {
        state.reads.push(`doc:${ref.id}`);
        const data = state.rows[ref.id as string];
        return { exists: data !== undefined, data: () => data };
      }
      state.reads.push(`query:${ref.field}`);
      return {
        docs: Object.entries(state.rows)
          .filter(([, d]) => d[ref.field as string] === ref.value)
          .map(([id]) => ({ id })),
      };
    },
    update: (ref: { id: string }, data: Row) => {
      state.updates.push([ref.id, data]);
    },
  };
  return {
    adminDb: {
      collection: () => users,
      runTransaction: async <T>(fn: (t: typeof tx) => Promise<T>) => fn(tx),
    },
  };
});

import { listPeople, setPowers } from "./server";

beforeEach(() => {
  state.rows = {};
  state.reads = [];
  state.updates = [];
});

describe("setPowers", () => {
  it("writes both powers, and reads the caller, the target and both admin lists in the transaction", async () => {
    state.rows = {
      a: { role: "finder", isAdmin: true },
      b: { role: "creative" },
    };
    const d = await setPowers("a", "b", { isAdmin: false, reviewCategories: ["Photographer"] });
    expect(d.ok).toBe(true);
    expect(state.updates).toEqual([["b", { isAdmin: false, reviewCategories: ["Photographer"] }]]);
    expect([...state.reads].sort()).toEqual(["doc:a", "doc:b", "query:isAdmin", "query:role"]);
  });

  it("refuses a caller whose admin power is gone, and writes nothing", async () => {
    state.rows = {
      a: { role: "finder", isAdmin: false },
      b: { role: "finder", isAdmin: true },
      c: { role: "finder", isAdmin: true },
    };
    const d = await setPowers("a", "b", { isAdmin: false, reviewCategories: [] });
    expect(d).toEqual({ ok: false, status: 403, error: "Only admins can do this." });
    expect(state.updates).toEqual([]);
  });

  it("still accepts a caller whose record uses the old admin role", async () => {
    state.rows = { a: { role: "admin" }, b: { role: "creative" } };
    const d = await setPowers("a", "b", { isAdmin: false, reviewCategories: ["Writer"] });
    expect(d.ok).toBe(true);
  });

  it("refuses removing your own admin power, and writes nothing", async () => {
    state.rows = { a: { role: "finder", isAdmin: true }, b: { role: "finder", isAdmin: true } };
    const d = await setPowers("a", "a", { isAdmin: false, reviewCategories: [] });
    expect(d).toMatchObject({ ok: false, status: 409 });
    expect(state.updates).toEqual([]);
  });

  it("counts an old-form admin when deciding who is left", async () => {
    // "old" is an admin by role only. Removing b still leaves a and old.
    state.rows = {
      a: { role: "finder", isAdmin: true },
      b: { role: "finder", isAdmin: true },
      old: { role: "admin" },
    };
    const d = await setPowers("a", "b", { isAdmin: false, reviewCategories: [] });
    expect(d.ok).toBe(true);
  });

  it("refuses an account that does not exist, and writes nothing", async () => {
    state.rows = { a: { role: "finder", isAdmin: true } };
    const d = await setPowers("a", "nobody", { isAdmin: false, reviewCategories: [] });
    expect(d).toMatchObject({ ok: false, status: 404 });
    expect(state.updates).toEqual([]);
  });
});

describe("listPeople", () => {
  it("returns every account with its powers, sorted by name", async () => {
    state.rows = {
      z: { name: "Zed", email: "z@kelele.test", role: "creative", reviewCategories: ["Writer"] },
      a: { name: "Amy", email: "a@kelele.test", role: "finder", isAdmin: true },
      o: { name: "Old", email: "o@kelele.test", role: "admin" },
    };
    const people = await listPeople();
    expect(people.map((p) => p.name)).toEqual(["Amy", "Old", "Zed"]);
    expect(people[0]).toEqual({
      uid: "a", name: "Amy", email: "a@kelele.test", role: "finder", isAdmin: true, reviewCategories: [],
    });
    expect(people[1].isAdmin).toBe(true);
    expect(people[2].reviewCategories).toEqual(["Writer"]);
  });
});
