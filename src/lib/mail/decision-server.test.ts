import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Row = Record<string, unknown>;
const state: {
  creators: Record<string, { data: Row; contact?: Row; review?: Row }>;
  log: Row[];
  sent: { to: string; subject: string; text: string; wait: boolean | undefined }[];
  fail: Error | null;
} = { creators: {}, log: [], sent: [], fail: null };

vi.mock("firebase-admin/firestore", () => {
  class Timestamp {
    constructor(private d: Date) {}
    toDate() { return this.d; }
    static now() { return new Timestamp(new Date("2026-10-05T10:00:00Z")); }
  }
  return { Timestamp };
});

vi.mock("@/lib/firebase/admin", () => ({
  adminDb: {
    collection: (name: string) => {
      if (name === "mailLog") return { doc: () => ({ set: async (row: Row) => { state.log.push(row); } }) };
      return {
        doc: (id: string) => ({
          get: async () => ({ exists: id in state.creators, data: () => state.creators[id]?.data }),
          collection: (sub: string) => ({
            doc: () => ({ get: async () => ({ data: () => (sub === "contact" ? state.creators[id]?.contact : state.creators[id]?.review) }) }),
          }),
        }),
      };
    },
  },
}));

// Made inside vi.hoisted, because vi.mock runs before the rest of the file.
const { MailRefusedError, EmailNotConfiguredError } = vi.hoisted(() => ({
  MailRefusedError: class extends Error {},
  EmailNotConfiguredError: class extends Error {},
}));
vi.mock("./send", () => ({
  MailRefusedError,
  EmailNotConfiguredError,
  sendMail: async ({ to, content, wait }: { to: string; content: { subject: string; plainText: string }; wait?: boolean }) => {
    if (state.fail) throw state.fail;
    state.sent.push({ to, subject: content.subject, text: content.plainText, wait });
    return { id: "msg-9" };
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
  loadTemplate: async () => ({
    subject: "About your application, {{first_name}}",
    body: "Hi {{name}},\n\nHere's why:\n\n{{feedback}}\n\nApply again from {{reapply_date}}. {{dashboard_url}}\n\nGenius Team",
  }),
}));

import { previewDecision, sendDecision } from "./decision-server";

beforeEach(() => {
  state.creators = {
    c1: {
      data: { userId: "u-applicant", name: "Amina Nakato", primarySkill: "Illustrator" },
      contact: { email: " amina@kelele.test " },
      review: { reapplyAfter: "2027-01-05" },
    },
  };
  state.log = [];
  state.sent = [];
  state.fail = null;
  process.env.SITE_URL = "https://genius.example";
});

describe("previewDecision", () => {
  it("fills the email in for the admin to read, and says where it goes", async () => {
    const p = await previewDecision("u-admin", "c1", "decision_not_yet", "Portfolio is thin.");
    expect(p).toEqual({
      ok: true,
      to: "amina@kelele.test",
      subject: "About your application, Amina",
      body: "Hi Amina Nakato,\n\nHere's why:\n\nPortfolio is thin.\n\nApply again from 5 January 2027. https://genius.example/dashboard\n\nGenius Team",
      unknown: [],
    });
  });

  it("writes to the address on the account, not the one in the contact details", async () => {
    accounts["u-applicant"] = "account@kelele.test";
    const p = await previewDecision("u-admin", "c1", "decision_verified", "");
    expect(p.ok && p.to).toBe("account@kelele.test");
    delete accounts["u-applicant"];
  });

  it("closes the gap an empty feedback leaves", async () => {
    const p = await previewDecision("u-admin", "c1", "decision_verified", "");
    expect(p.ok && p.body).toBe("Hi Amina Nakato,\n\nHere's why:\n\nApply again from 5 January 2027. https://genius.example/dashboard\n\nGenius Team");
  });

  it("refuses an application that is gone", async () => {
    expect(await previewDecision("u-admin", "nope", "decision_verified", "")).toMatchObject({ ok: false, status: 404 });
  });

  it("refuses an admin writing about their own application", async () => {
    expect(await previewDecision("u-applicant", "c1", "decision_verified", "")).toMatchObject({ ok: false, status: 409 });
  });

  it("refuses when there is no address to write to", async () => {
    state.creators.c1.contact = { email: "  " };
    expect(await previewDecision("u-admin", "c1", "decision_verified", "")).toMatchObject({ ok: false, status: 409 });
  });
});

describe("sendDecision", () => {
  it("sends the text the admin approved, waits for it, and records who sent it", async () => {
    const r = await sendDecision("u-admin", "c1", "decision_verified", "Good news", "Hi Amina,\n\nYou are in.\n\nGenius Team");
    expect(r).toEqual({ ok: true, sentAt: "2026-10-05T10:00:00.000Z" });
    expect(state.sent).toEqual([{ to: "amina@kelele.test", subject: "Good news", text: "Hi Amina,\n\nYou are in.\n\nGenius Team", wait: undefined }]);
    expect(state.log).toMatchObject([{ creatorId: "c1", key: "decision_verified", status: "sent", sentBy: "u-admin", messageId: "msg-9" }]);
    expect(JSON.stringify(state.log)).not.toContain("amina@kelele.test");
  });

  it("records a second send as its own entry", async () => {
    await sendDecision("u-admin", "c1", "decision_verified", "One", "Text");
    await sendDecision("u-admin", "c1", "decision_verified", "Two", "Text");
    expect(state.sent.length).toBe(2);
    expect(state.log.length).toBe(2);
  });

  it("refuses to send a placeholder nobody filled in, and sends nothing", async () => {
    const r = await sendDecision("u-admin", "c1", "decision_verified", "Hi {{first_name}}", "Text");
    expect(r).toMatchObject({ ok: false, status: 400 });
    expect(state.sent).toEqual([]);
    expect(state.log).toEqual([]);
  });

  it("refuses to send the feedback marker", async () => {
    const r = await sendDecision("u-admin", "c1", "decision_not_yet", "Hi", "Why:\n\n[Add specific feedback here]");
    expect(r).toMatchObject({ ok: false, status: 400 });
    expect(state.sent).toEqual([]);
  });

  it("refuses an admin writing about their own application", async () => {
    expect(await sendDecision("u-applicant", "c1", "decision_verified", "Hi", "Text")).toMatchObject({ ok: false, status: 409 });
    expect(state.sent).toEqual([]);
  });

  it("says so when the allow list refuses the address, and records the failure", async () => {
    state.fail = new MailRefusedError("no");
    const r = await sendDecision("u-admin", "c1", "decision_verified", "Hi", "Text");
    expect(r).toMatchObject({ ok: false, status: 409 });
    expect(r.ok === false && r.error).toContain("Nothing was sent");
    expect(state.log).toMatchObject([{ status: "failed", sentBy: "u-admin" }]);
  });

  it("says nothing reached the applicant when the mail service fails", async () => {
    state.fail = new Error("Azure down");
    const r = await sendDecision("u-admin", "c1", "decision_verified", "Hi", "Text");
    expect(r).toMatchObject({ ok: false, status: 502 });
    expect(state.log).toMatchObject([{ status: "failed", reason: "Azure down" }]);
  });
});
