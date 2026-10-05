import { describe, expect, it } from "vitest";
import { cleanCreator, isInstagram, isWebLink, repairLink, splitPatch } from "./clean-bad-links.mjs";
import { CONTACT_FIELDS } from "../src/types/creator-contact";
import {
  isWebLink as formIsWebLink,
  isInstagram as formIsInstagram,
} from "../src/lib/apply/schema";

// The script exists to make stored records pass the form. If its idea of an
// address ever drifts from the form's, it would either leave people stuck or
// throw away addresses the form would have taken.
describe("the script agrees with the form about what an address is", () => {
  const samples = [
    "https://example.com",
    "http://example.com/a/b?c=1",
    "https://sub.example.co.uk",
    "www.example.com",
    "example.com",
    "my site",
    "",
    "   ",
    "https://",
    "https://nodot",
    "@solomon.shoots",
    "solomon.shoots",
    "not a handle!",
  ];

  for (const s of samples) {
    it(`reads ${JSON.stringify(s)} the same way`, () => {
      expect(isWebLink(s)).toBe(formIsWebLink(s));
      expect(isInstagram(s)).toBe(formIsInstagram(s));
    });
  }
});

describe("mending an address", () => {
  it("leaves a good one alone", () => {
    expect(repairLink("https://example.com")).toBe("https://example.com");
  });

  it("puts the missing https:// on one that is otherwise fine", () => {
    expect(repairLink("www.example.com")).toBe("https://www.example.com");
    expect(repairLink("example.com/work")).toBe("https://example.com/work");
  });

  it("gives up on prose", () => {
    // The value that started all this.
    expect(repairLink("my site")).toBeNull();
    expect(repairLink("ask me")).toBeNull();
    expect(repairLink("nodot")).toBeNull();
  });

  it("keeps an empty field empty rather than calling it broken", () => {
    expect(repairLink("")).toBe("");
    expect(repairLink("   ")).toBe("");
  });
});

describe("cleaning one record", () => {
  it("leaves a record that is already fine untouched", () => {
    expect(
      cleanCreator({
        website: "https://example.com",
        instagram: "@solomon.shoots",
        featuredVideoUrls: ["https://youtu.be/a"],
      }),
    ).toBeNull();
  });

  it("clears the website nobody can follow", () => {
    const out = cleanCreator({ website: "my site" });
    expect(out.patch).toEqual({ website: "" });
    expect(out.notes[0]).toMatchObject({ field: "website", before: "my site", what: "cleared" });
  });

  it("keeps an Instagram handle, which is not meant to be a link", () => {
    expect(cleanCreator({ instagram: "@solomon.shoots" })).toBeNull();
  });

  it("takes out a named link whose address cannot be mended, name and all", () => {
    // Clearing only the address would leave a named link with none, which
    // the form refuses just as loudly, so the person would still be stuck.
    const out = cleanCreator({
      externalLinks: [
        { label: "Press kit", url: "ask me" },
        { label: "Portfolio", url: "portfolio.example.com" },
      ],
    });
    expect(out.patch.externalLinks).toEqual([
      { label: "Portfolio", url: "https://portfolio.example.com" },
    ]);
  });

  it("drops a video link that is not a link and keeps the rest", () => {
    const out = cleanCreator({
      featuredVideoUrls: ["https://youtu.be/a", "coming soon", "vimeo.com/2"],
    });
    expect(out.patch.featuredVideoUrls).toEqual([
      "https://youtu.be/a",
      "https://vimeo.com/2",
    ]);
  });

  it("reaches inside a project's videos too", () => {
    const out = cleanCreator({
      projects: [
        { title: "Film", videoUrls: ["ask me"] },
        { title: "Other", videoUrls: ["https://vimeo.com/3"] },
      ],
    });
    expect(out.patch.projects[0].videoUrls).toEqual([]);
    expect(out.patch.projects[1].videoUrls).toEqual(["https://vimeo.com/3"]);
  });

  it("says what every record used to hold", () => {
    const out = cleanCreator({ website: "my site", youtube: "example.com" });
    expect(out.notes.map((n) => n.what)).toEqual(["cleared", "mended"]);
    expect(out.notes.map((n) => n.before)).toEqual(["my site", "example.com"]);
  });
});

describe("a patch is split between the two documents", () => {
  it("sends links to the private contact record and the rest to the creator record", () => {
    const { contact, creator } = splitPatch({
      website: "https://a.example",
      instagram: "@a",
      externalLinks: [],
      featuredVideoUrls: ["https://v.example/1"],
      projects: [],
    });
    expect(Object.keys(contact).sort()).toEqual(["externalLinks", "instagram", "website"]);
    expect(Object.keys(creator).sort()).toEqual(["featuredVideoUrls", "projects"]);
  });

  it("only ever sends the private record a field that is a contact detail", () => {
    const everything = cleanCreator({
      website: "a.example", youtube: "b.example", behance: "c.example", linkedin: "d.example",
      portfolioOther: "e.example", instagram: "f.example/x",
      externalLinks: [{ label: "L", url: "g.example" }],
      featuredVideoUrls: ["h.example"],
    });
    const { contact } = splitPatch(everything.patch);
    for (const key of Object.keys(contact)) expect(CONTACT_FIELDS).toContain(key);
    expect(Object.keys(contact).length).toBe(7);
  });
});
