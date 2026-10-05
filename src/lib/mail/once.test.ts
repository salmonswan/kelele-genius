import { describe, expect, it } from "vitest";
import { claimDecision, firstNameOf, pickTemplate } from "./once";
import { DEFAULT_TEMPLATES } from "./defaults";

const NOW = new Date("2026-10-05T12:00:00Z");
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000);

describe("claimDecision", () => {
  it("sends when nothing was ever recorded", () => {
    expect(claimDecision(null, NOW)).toBe("send");
  });

  it("does not send a second time once one was sent", () => {
    expect(claimDecision({ status: "sent", at: ago(1) }, NOW)).toBe("skip");
    expect(claimDecision({ status: "sent", at: ago(100000) }, NOW)).toBe("skip");
  });

  it("does not send while another request is in the middle of sending", () => {
    // A double click, or the same request retried by the browser.
    expect(claimDecision({ status: "sending", at: ago(1) }, NOW)).toBe("skip");
  });

  it("tries again when an earlier attempt failed", () => {
    expect(claimDecision({ status: "failed", at: ago(1) }, NOW)).toBe("send");
  });

  it("tries again when an earlier attempt was left unfinished", () => {
    // The server stopped between claiming and sending. Left alone, nobody
    // would ever get this email.
    expect(claimDecision({ status: "sending", at: ago(11) }, NOW)).toBe("send");
  });

  it("treats a record it cannot read as unfinished, not as sent", () => {
    expect(claimDecision({ status: "what", at: ago(1) }, NOW)).toBe("skip");
    expect(claimDecision({ status: "what", at: ago(20) }, NOW)).toBe("send");
  });
});

describe("pickTemplate", () => {
  const cms = { subject: "From the CMS", body: "Hello from the CMS" };

  it("uses the CMS copy when there is one", () => {
    expect(pickTemplate("received", cms)).toEqual({ template: cms, source: "cms" });
  });

  it("falls back to the built-in copy when the CMS has none", () => {
    expect(pickTemplate("received", null)).toEqual({ template: DEFAULT_TEMPLATES.received, source: "built-in" });
  });

  it("falls back when the CMS copy is blank, so nobody gets an empty email", () => {
    expect(pickTemplate("received", { subject: "  ", body: "Hello" }).source).toBe("built-in");
    expect(pickTemplate("received", { subject: "Hi", body: " \n " }).source).toBe("built-in");
  });
});

describe("firstNameOf", () => {
  it("takes the first word, or says there when there is no name", () => {
    expect(firstNameOf("Amina Nakato")).toBe("Amina");
    expect(firstNameOf("  Amina  ")).toBe("Amina");
    expect(firstNameOf("")).toBe("there");
  });
});
