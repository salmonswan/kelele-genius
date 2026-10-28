import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Row = Record<string, unknown>;
const state: {
  log: Record<string, Row>;
  creators: { id: string; data: Row; contact?: Row }[];
  sent: { to: string; subject: string; wait: boolean | undefined }[];
  failSend: Error | null;
} = { log: {}, creators: [], sent: [], failSend: null };

vi.mock("firebase-admin/firestore", () => {
  class Timestamp {
    constructor(private d: Date) {}
    toDate() { return this.d; }
    static fromDate(d: Date) { return new Timestamp(d); }
    static now() { return new Timestamp(new Date()); }
  }
  return { Timestamp };
});

vi.mock("@/lib/firebase/admin", () => {
  const logRef = (id: string) => ({
    id,
    update: async (patch: Row) => { state.log[id] = { ...state.log[id], ...patch }; },
  });
  const tx = {
    get: async (ref: { id: string }) => ({ exists: ref.id in state.log, data: () => state.log[ref.id] }),
    set: (ref: { id: string }, data: Row) => { state.log[ref.id] = data; },
  };
  return {
    adminDb: {
      collection: (name: string) => {
        if (name === "mailLog") return { doc: logRef };
        return {
          where: (_f: string, _op: string, uid: unknown) => ({
            limit: () => ({
              get: async () => ({
                docs: state.creators.filter((c) => c.data.userId === uid).map((c) => ({
                  id: c.id,
                  data: () => c.data,
                  ref: { collection: () => ({ doc: () => ({ get: async () => ({ data: () => c.contact }) }) }) },
                })),
              }),
            }),
          }),
        };
      },
      runTransaction: async <T>(fn: (t: typeof tx) => Promise<T>) => fn(tx),
    },
  };
});

vi.mock("./send", () => ({
  sendMail: async ({ to, content, wait }: { to: string; content: { subject: string }; wait?: boolean }) => {
    if (state.failSend) throw state.failSend;
    state.sent.push({ to, subject: content.subject, wait });
    return { id: "msg-1" };
  },
}));
// The account's address when the test gives the account one, the contact
// email otherwise, as the real function does for a record with no account.
const accounts: Record<string, string> = {};
vi.mock("./address", () => ({
  applicantAddress: async (userId: unknown, contactEmail: unknown) =>
    (typeof userId === "string" && accounts[userId]) || (typeof contactEmail === "string" ? contactEmail.trim() : ""),
}));
vi.mock("./templates-server", () => ({
  loadTemplate: async () => ({ subject: "Got it, {{first_name}}", body: "Hi {{first_name}}, a {{skill}}. {{dashboard_url}}" }),
}));

import { sendOnce, sendReceived } from "./server";

beforeEach(() => {
  state.log = {};
  state.creators = [];
  state.sent = [];
  state.failSend = null;
  process.env.SITE_URL = "https://genius.example/";
});

describe("sendOnce", () => {
  it("sends, and records that it did, with no address in the record", async () => {
    expect(await sendOnce("c1", "received", "a@kelele.test", { first_name: "Amina" })).toBe("sent");
    expect(state.sent).toEqual([{ to: "a@kelele.test", subject: "Got it, Amina", wait: false }]);
    expect(state.log["c1_received"].status).toBe("sent");
    expect(JSON.stringify(state.log)).not.toContain("a@kelele.test");
  });

  it("does not send the same email to the same creator twice", async () => {
    await sendOnce("c1", "received", "a@kelele.test", {});
    expect(await sendOnce("c1", "received", "a@kelele.test", {})).toBe("already");
    expect(state.sent.length).toBe(1);
  });

  it("still sends a different email, and the same email to another creator", async () => {
    await sendOnce("c1", "received", "a@kelele.test", {});
    expect(await sendOnce("c1", "review_started", "a@kelele.test", {})).toBe("sent");
    expect(await sendOnce("c2", "received", "b@kelele.test", {})).toBe("sent");
    expect(state.sent.length).toBe(3);
  });

  it("records a failure, does not throw, and tries again next time", async () => {
    state.failSend = new Error("Azure said no");
    expect(await sendOnce("c1", "received", "a@kelele.test", {})).toBe("failed");
    expect(state.log["c1_received"].status).toBe("failed");
    expect(state.log["c1_received"].reason).toBe("Azure said no");
    state.failSend = null;
    expect(await sendOnce("c1", "received", "a@kelele.test", {})).toBe("sent");
  });

  it("sends nothing and claims nothing when there is no address", async () => {
    expect(await sendOnce("c1", "received", "  ", {})).toBe("no-address");
    expect(state.sent).toEqual([]);
    expect(state.log).toEqual({});
  });
});

describe("sendReceived", () => {
  it("writes to the address in the private contact record of a pending application", async () => {
    state.creators = [{
      id: "c1",
      data: { userId: "u1", name: "Amina Nakato", status: "pending", primarySkill: "Illustrator", email: "stale@kelele.test" },
      contact: { email: "amina@kelele.test" },
    }];
    expect(await sendReceived("u1")).toBe("sent");
    expect(state.sent).toEqual([{ to: "amina@kelele.test", subject: "Got it, Amina", wait: false }]);
  });

  it("prefers the address on the account over the one in the contact details", async () => {
    accounts.u9 = "account@kelele.test";
    state.creators = [{ id: "c9", data: { userId: "u9", name: "A B", status: "pending" }, contact: { email: "shop@kelele.test" } }];
    expect(await sendReceived("u9")).toBe("sent");
    expect(state.sent[0].to).toBe("account@kelele.test");
    delete accounts.u9;
  });

  it("says nothing to someone whose application was decided long ago", async () => {
    state.creators = [{ id: "c1", data: { userId: "u1", name: "A", status: "verified" }, contact: { email: "a@kelele.test" } }];
    expect(await sendReceived("u1")).toBe("no-application");
    expect(state.sent).toEqual([]);
  });

  it("says nothing to an account with no application", async () => {
    expect(await sendReceived("nobody")).toBe("no-application");
  });

  it("reports no address when the private record has none", async () => {
    state.creators = [{ id: "c1", data: { userId: "u1", name: "A", status: "pending" }, contact: {} }];
    expect(await sendReceived("u1")).toBe("no-address");
  });
});
