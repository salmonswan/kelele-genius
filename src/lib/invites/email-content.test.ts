import { describe, expect, it } from "vitest";
import { inviteEmailContent } from "./email-content";

const args = {
  code: "KMX7H4QP",
  siteUrl: "https://genius-staging.fikia.app",
  expiresAt: new Date("2026-10-18T09:00:00Z"),
};

describe("inviteEmailContent", () => {
  const c = inviteEmailContent(args);

  it("shows the code the way the creator types it", () => {
    expect(c.plainText).toContain("KMX7-H4QP");
    expect(c.html).toContain("KMX7-H4QP");
  });

  it("links to the apply page with the code, on the given site", () => {
    const link = "https://genius-staging.fikia.app/apply?code=KMX7-H4QP";
    expect(c.plainText).toContain(link);
    expect(c.html).toContain(`href="${link}"`);
  });

  it("states the expiry date in Kampala time", () => {
    expect(c.plainText).toContain("18 October 2026");
  });

  it("uses no em or en dashes", () => {
    for (const s of [c.subject, c.plainText, c.html]) {
      expect(s).not.toMatch(/[\u2013\u2014]/);
    }
  });

  it("drops a trailing slash on the site address", () => {
    const d = inviteEmailContent({ ...args, siteUrl: "https://genius-staging.fikia.app/" });
    expect(d.plainText).toContain("https://genius-staging.fikia.app/apply?code=");
  });
});
