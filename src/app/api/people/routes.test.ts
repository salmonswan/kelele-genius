import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

vi.mock("server-only", () => ({}));

const requireAdmin = vi.fn();
const listPeople = vi.fn();
const setPowers = vi.fn();
vi.mock("@/lib/auth/verify-request", () => ({ requireAdmin: (req: Request) => requireAdmin(req) }));
vi.mock("@/lib/people/server", () => ({
  listPeople: () => listPeople(),
  setPowers: (...args: unknown[]) => setPowers(...args),
}));

import { GET } from "./route";
import { PUT } from "./[uid]/powers/route";

const refused = () => ({
  error: NextResponse.json({ error: "Only admins can do this." }, { status: 403 }),
});
const put = (body: unknown) =>
  PUT(
    new Request("http://x/api/people/b/powers", { method: "PUT", body: JSON.stringify(body) }),
    { params: Promise.resolve({ uid: "b" }) },
  );

beforeEach(() => {
  requireAdmin.mockReset();
  listPeople.mockReset();
  setPowers.mockReset();
});

describe("GET /api/people", () => {
  it("refuses someone who is not an admin, and reads no accounts", async () => {
    requireAdmin.mockResolvedValue(refused());
    const res = await GET(new Request("http://x/api/people"));
    expect(res.status).toBe(403);
    expect(listPeople).not.toHaveBeenCalled();
  });

  it("returns the accounts to an admin", async () => {
    requireAdmin.mockResolvedValue({ uid: "a" });
    listPeople.mockResolvedValue([{ uid: "b" }]);
    const res = await GET(new Request("http://x/api/people"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ people: [{ uid: "b" }] });
  });

  it("answers 500 with a message when the read fails", async () => {
    requireAdmin.mockResolvedValue({ uid: "a" });
    listPeople.mockRejectedValue(new Error("boom"));
    const res = await GET(new Request("http://x/api/people"));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toMatch(/Could not load accounts/);
  });
});

describe("PUT /api/people/{uid}/powers", () => {
  it("refuses someone who is not an admin, and changes nothing", async () => {
    requireAdmin.mockResolvedValue(refused());
    const res = await put({ isAdmin: true, reviewCategories: [] });
    expect(res.status).toBe(403);
    expect(setPowers).not.toHaveBeenCalled();
  });

  it("refuses an unknown category before touching the database", async () => {
    requireAdmin.mockResolvedValue({ uid: "a" });
    const res = await put({ isAdmin: false, reviewCategories: ["Juggler"] });
    expect(res.status).toBe(400);
    expect(setPowers).not.toHaveBeenCalled();
  });

  it("passes the caller, the target and the change on, and returns the change", async () => {
    requireAdmin.mockResolvedValue({ uid: "a" });
    const change = { isAdmin: false, reviewCategories: ["Photographer"] };
    setPowers.mockResolvedValue({ ok: true, change });
    const res = await put(change);
    expect(setPowers).toHaveBeenCalledWith("a", "b", change, null);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(change);
  });

  it("passes on what the form expected, so a change made meanwhile can be refused", async () => {
    requireAdmin.mockResolvedValue({ uid: "a" });
    const change = { isAdmin: true, reviewCategories: [] };
    const expected = { isAdmin: false, reviewCategories: ["Photographer"] };
    setPowers.mockResolvedValue({ ok: true, change });
    await put({ ...change, expected });
    expect(setPowers).toHaveBeenCalledWith("a", "b", change, expected);
  });

  it("hands a refusal back with its own status and message", async () => {
    requireAdmin.mockResolvedValue({ uid: "a" });
    setPowers.mockResolvedValue({
      ok: false, status: 409, error: "This is the last admin. Make someone else an admin first.",
    });
    const res = await put({ isAdmin: false, reviewCategories: [] });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("This is the last admin. Make someone else an admin first.");
  });
});
