import { describe, expect, it } from "vitest";
import { creatorFromFirestore, creatorToFirestore, toPublicCreator } from "./creator";
import {
  CONTACT_FIELDS,
  EMPTY_CONTACT,
  contactFromCreator,
  contactFromMap,
  hasAnyContact,
  withContact,
} from "./creator-contact";

const STORED = {
  name: "Brian Kizza",
  bio: "3D artist",
  email: "brian@example.com",
  phone: "+256 700 000 000",
  whatsapp: "+256 701 111 111",
  website: "https://brian.example",
  behance: "https://behance.net/brian",
  instagram: "@brian3d",
  youtube: "https://youtube.com/@brian",
  linkedin: "https://linkedin.com/in/brian",
  portfolioOther: "https://other.example/brian",
  externalLinks: [{ label: "Shop", url: "https://shop.example/brian" }],
};
const SECRETS = [
  "brian@example.com", "+256 700 000 000", "+256 701 111 111", "brian.example",
  "behance.net", "@brian3d", "youtube.com/@brian", "linkedin.com/in/brian",
  "other.example", "shop.example",
];

describe("the ten contact fields", () => {
  it("are exactly these", () => {
    expect([...CONTACT_FIELDS].sort()).toEqual([
      "behance", "email", "externalLinks", "instagram", "linkedin", "phone",
      "portfolioOther", "website", "whatsapp", "youtube",
    ]);
  });
});

describe("toPublicCreator", () => {
  it("lets no contact detail through, not even one still on the creator document", () => {
    const pub = toPublicCreator(creatorFromFirestore("abc", STORED));
    const serialised = JSON.stringify(pub);
    for (const secret of SECRETS) expect(serialised).not.toContain(secret);
  });

  it("still carries what the profile shows to everyone", () => {
    const pub = toPublicCreator(creatorFromFirestore("abc", STORED));
    expect(pub.name).toBe("Brian Kizza");
    expect(pub.bio).toBe("3D artist");
    // The fields stay on the type, empty, so the layout needs no special case.
    expect(pub.email).toBe("");
    expect(pub.externalLinks).toEqual([]);
  });
});

describe("creatorToFirestore", () => {
  it("writes none of the contact fields to the creator document", () => {
    const creator = creatorFromFirestore("abc", STORED);
    const written = creatorToFirestore(creator);
    for (const field of CONTACT_FIELDS) expect(Object.keys(written)).not.toContain(field);
    const serialised = JSON.stringify(written);
    for (const secret of SECRETS) expect(serialised).not.toContain(secret);
  });

  it("still writes the rest of the profile", () => {
    const written = creatorToFirestore(creatorFromFirestore("abc", STORED));
    expect(written.name).toBe("Brian Kizza");
    expect(written.bio).toBe("3D artist");
  });
});

describe("contactFromCreator", () => {
  it("picks the ten fields off a record that has not been moved yet", () => {
    const contact = contactFromCreator(creatorFromFirestore("abc", STORED));
    expect(contact).toEqual({
      email: "brian@example.com",
      phone: "+256 700 000 000",
      whatsapp: "+256 701 111 111",
      website: "https://brian.example",
      behance: "https://behance.net/brian",
      instagram: "@brian3d",
      youtube: "https://youtube.com/@brian",
      linkedin: "https://linkedin.com/in/brian",
      portfolioOther: "https://other.example/brian",
      externalLinks: [{ label: "Shop", url: "https://shop.example/brian" }],
    });
  });
});

describe("contactFromMap", () => {
  it("reads a stored private record", () => {
    expect(contactFromMap({ email: "a@b.test", externalLinks: [{ label: "L", url: "https://l.test" }] }))
      .toEqual({ ...EMPTY_CONTACT, email: "a@b.test", externalLinks: [{ label: "L", url: "https://l.test" }] });
  });

  it("turns anything that is not text into empty, and drops broken links", () => {
    const c = contactFromMap({ email: 7, phone: null, externalLinks: "nope" });
    expect(c).toEqual(EMPTY_CONTACT);
    expect(contactFromMap({ externalLinks: [null, { label: "L" }] }).externalLinks)
      .toEqual([{ label: "", url: "" }, { label: "L", url: "" }]);
  });
});

describe("hasAnyContact", () => {
  it("is false for an empty record and true once one field is filled", () => {
    expect(hasAnyContact(EMPTY_CONTACT)).toBe(false);
    expect(hasAnyContact({ ...EMPTY_CONTACT, phone: "1" })).toBe(true);
    expect(hasAnyContact({ ...EMPTY_CONTACT, externalLinks: [{ label: "a", url: "b" }] })).toBe(true);
  });
});

describe("withContact", () => {
  it("puts the private record's details onto a creator for someone allowed to see them", () => {
    const pub = toPublicCreator(creatorFromFirestore("abc", STORED));
    const full = withContact(pub, { ...EMPTY_CONTACT, email: "new@example.com", phone: "123" });
    expect(full.email).toBe("new@example.com");
    expect(full.phone).toBe("123");
    expect(full.name).toBe("Brian Kizza");
  });

  it("falls back to the creator's own fields when there is no private record yet", () => {
    const creator = creatorFromFirestore("abc", STORED);
    expect(withContact(creator, null).email).toBe("brian@example.com");
  });
});
