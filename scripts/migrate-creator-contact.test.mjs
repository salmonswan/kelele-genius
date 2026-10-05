import { describe, expect, it } from "vitest";
import { CONTACT_FIELDS as SCRIPT_FIELDS, planCopy, planStrip, pickContact } from "./migrate-creator-contact.mjs";
import { CONTACT_FIELDS as APP_FIELDS } from "../src/types/creator-contact";

const FULL = {
  name: "Brian", bio: "3D",
  email: "b@example.com", phone: "+256700", whatsapp: "", website: "https://b.example",
  behance: "", instagram: "@b", youtube: "", linkedin: "", portfolioOther: "",
  externalLinks: [{ label: "Shop", url: "https://shop.example" }],
};

describe("the script and the app agree on which fields are contact details", () => {
  it("lists the same ten", () => {
    expect([...SCRIPT_FIELDS].sort()).toEqual([...APP_FIELDS].sort());
  });
});

describe("pickContact", () => {
  it("takes the ten fields and nothing else, with blanks for what is missing", () => {
    expect(pickContact({ name: "Brian", email: "b@example.com", phone: 7 })).toEqual({
      email: "b@example.com", phone: "", whatsapp: "", website: "", behance: "",
      instagram: "", youtube: "", linkedin: "", portfolioOther: "", externalLinks: [],
    });
  });
});

describe("planCopy", () => {
  it("copies when the creator record carries details and no private record exists", () => {
    const plan = planCopy(FULL, null);
    expect(plan.action).toBe("copy");
    expect(plan.contact.email).toBe("b@example.com");
    expect(plan.contact.externalLinks).toEqual([{ label: "Shop", url: "https://shop.example" }]);
    expect(Object.keys(plan.contact)).not.toContain("name");
  });

  it("never overwrites a private record that already exists", () => {
    // The app may have saved a newer one since. The creator record's copy is
    // the stale one.
    expect(planCopy(FULL, { email: "newer@example.com" })).toEqual({
      action: "skip", why: "already has a private record",
    });
  });

  it("skips a creator record with no details on it", () => {
    expect(planCopy({ name: "Brian", email: "", externalLinks: [] }, null)).toEqual({
      action: "skip", why: "no contact details on the creator record",
    });
  });
});

describe("planStrip", () => {
  it("strips when the private record holds the same details", () => {
    const plan = planStrip(FULL, pickContact(FULL));
    expect(plan.action).toBe("strip");
    expect([...plan.fields].sort()).toEqual([...SCRIPT_FIELDS].sort());
  });

  it("strips only the fields that are actually on the record", () => {
    const plan = planStrip({ name: "Brian", email: "b@example.com" }, pickContact({ email: "b@example.com" }));
    expect(plan).toEqual({ action: "strip", fields: ["email"] });
  });

  it("refuses when there are details and no private record, so nothing is lost", () => {
    expect(planStrip(FULL, null)).toEqual({
      action: "refuse", why: "has contact details but no private record. Run --copy first",
    });
  });

  it("strips a stale copy when the private record is newer", () => {
    // After the app is live an owner's save updates only the private record.
    // The copy on the creator record is then out of date, and removing it
    // loses nothing.
    const newer = { ...pickContact(FULL), phone: "+256799" };
    expect(planStrip(FULL, newer).action).toBe("strip");
  });

  it("strips empty leftover fields without needing a private record", () => {
    expect(planStrip({ name: "Brian", email: "", externalLinks: [] }, null)).toEqual({
      action: "strip", fields: ["email", "externalLinks"],
    });
  });

  it("has nothing to do on a clean record", () => {
    expect(planStrip({ name: "Brian", bio: "3D" }, pickContact(FULL))).toEqual({
      action: "skip", why: "nothing to remove",
    });
  });
});
