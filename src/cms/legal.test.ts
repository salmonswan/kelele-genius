import { describe, expect, it } from "vitest";
import { formatLastUpdated, legalDocumentQuery, pickLegalVersion, type LegalVersion } from "./legal";

function version(over: Partial<LegalVersion>): LegalVersion {
  return {
    id: over.id ?? "v",
    kind: "terms",
    status: "published",
    title: "Terms and Conditions",
    body: "<p>x</p>",
    published_at: null,
    date_created: null,
    date_updated: null,
    ...over,
  };
}

describe("formatLastUpdated", () => {
  it("shows month and year", () => {
    expect(formatLastUpdated("2026-04-15T09:00:00.000Z")).toBe("April 2026");
  });

  it("reads the date in Kampala, not in UTC", () => {
    // 22:30 UTC on 30 April is 01:30 on 1 May in Kampala.
    expect(formatLastUpdated("2026-04-30T22:30:00.000Z")).toBe("May 2026");
    // 20:59 UTC on 30 April is 23:59 the same day in Kampala.
    expect(formatLastUpdated("2026-04-30T20:59:00.000Z")).toBe("April 2026");
  });

  it("returns null for an empty or broken value rather than inventing a date", () => {
    expect(formatLastUpdated(null)).toBeNull();
    expect(formatLastUpdated("")).toBeNull();
    expect(formatLastUpdated("not a date")).toBeNull();
  });
});

describe("pickLegalVersion on the public site", () => {
  it("takes the newest published version", () => {
    const rows = [
      version({ id: "old", published_at: "2026-04-01T00:00:00.000Z" }),
      version({ id: "new", published_at: "2026-06-01T00:00:00.000Z" }),
    ];
    expect(pickLegalVersion(rows, false)?.id).toBe("new");
  });

  it("never shows a draft, even one that arrived in the read", () => {
    const rows = [
      version({ id: "draft", status: "draft", published_at: "2027-01-01T00:00:00.000Z" }),
      version({ id: "live", published_at: "2026-04-01T00:00:00.000Z" }),
    ];
    expect(pickLegalVersion(rows, false)?.id).toBe("live");
  });

  it("breaks a tie on published_at by the creation date", () => {
    const rows = [
      version({ id: "first", published_at: "2026-04-01T00:00:00.000Z", date_created: "2026-04-01T08:00:00.000Z" }),
      version({ id: "second", published_at: "2026-04-01T00:00:00.000Z", date_created: "2026-04-02T08:00:00.000Z" }),
    ];
    expect(pickLegalVersion(rows, false)?.id).toBe("second");
  });

  it("returns null when nothing is published", () => {
    expect(pickLegalVersion([], false)).toBeNull();
    expect(pickLegalVersion([version({ status: "draft" })], false)).toBeNull();
  });
});

describe("pickLegalVersion in preview", () => {
  it("shows the draft rather than the published version", () => {
    const rows = [
      version({ id: "live", published_at: "2026-04-01T00:00:00.000Z" }),
      version({ id: "draft", status: "draft", published_at: null, date_created: "2026-09-01T00:00:00.000Z" }),
    ];
    expect(pickLegalVersion(rows, true)?.id).toBe("draft");
  });

  it("shows the draft saved most recently, whatever order the rows came in", () => {
    const a = version({ id: "a", status: "draft", date_created: "2026-09-01T00:00:00.000Z", date_updated: "2026-09-03T00:00:00.000Z" });
    const b = version({ id: "b", status: "draft", date_created: "2026-09-02T00:00:00.000Z", date_updated: null });
    expect(pickLegalVersion([a, b], true)?.id).toBe("a");
    expect(pickLegalVersion([b, a], true)?.id).toBe("a");
  });

  it("does not let an empty published_at decide which draft wins", () => {
    const dated = version({ id: "dated", status: "draft", published_at: "2027-01-01T00:00:00.000Z", date_created: "2026-09-01T00:00:00.000Z" });
    const undated = version({ id: "undated", status: "draft", published_at: null, date_created: "2026-09-05T00:00:00.000Z" });
    expect(pickLegalVersion([dated, undated], true)?.id).toBe("undated");
    expect(pickLegalVersion([undated, dated], true)?.id).toBe("undated");
  });

  it("falls back to the newest published version when there is no draft", () => {
    const rows = [
      version({ id: "old", published_at: "2026-04-01T00:00:00.000Z" }),
      version({ id: "new", published_at: "2026-06-01T00:00:00.000Z" }),
    ];
    expect(pickLegalVersion(rows, true)?.id).toBe("new");
  });
});

describe("legalDocumentQuery", () => {
  it("asks the public read for one version of one kind, newest first", () => {
    const query = legalDocumentQuery("terms", false);
    expect(query.collection).toBe("legal_documents");
    expect(query.filter).toEqual({ kind: { _eq: "terms" } });
    expect(query.sort).toEqual(["-published_at", "-date_created"]);
    expect(query.limit).toBe(1);
  });

  it("never asks for change_note", () => {
    expect(legalDocumentQuery("terms", false).fields).not.toContain("change_note");
    expect(legalDocumentQuery("privacy", true).fields).not.toContain("change_note");
  });

  it("reads every version in preview so the draft can be chosen", () => {
    const query = legalDocumentQuery("privacy", true);
    expect(query.limit).toBe(-1);
    expect(query.fields).toContain("date_updated");
  });
});
