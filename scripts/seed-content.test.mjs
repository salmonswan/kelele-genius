import { describe, expect, it } from "vitest";
import { SEED_DOCUMENTS } from "./seed-content.mjs";

const byType = (type) => SEED_DOCUMENTS.filter((doc) => doc._type === type);

// Reads all spans of a rich text array back into one string, so a fixture can
// be compared against the copy it replaced without caring about block shape.
function plain(blocks) {
  return blocks
    .map((block) => block.children.map((child) => child.text).join(""))
    .join("\n");
}

describe("seed content", () => {
  it("carries the About heading and intro verbatim", () => {
    const about = byType("aboutPage");
    expect(about).toHaveLength(1);
    expect(about[0]._id).toBe("aboutPage");
    expect(about[0].heading).toBe(
      "The Genius Platform for Discovering Verified Creatives in Uganda with Ease.",
    );
    expect(plain(about[0].intro)).toBe(
      "We provide independently verified profiles of amazing Ugandan multimedia creators. Kelele Collective acts as a trusted intermediary, opening up our network to recommend the right creators for the job at hand. Proudly Ugandan.",
    );
  });

  it("carries all five FAQ entries in their original order", () => {
    const faqs = byType("faq").sort((a, b) => a.order - b.order);
    expect(faqs).toHaveLength(5);
    expect(faqs.map((f) => f.question)).toEqual([
      "Why does Uganda need a dedicated creators platform?",
      "Is Genius a free service?",
      "How do you verify creators?",
      "How do I get a Genius profile?",
      "Is it hard to get verified?",
    ]);
  });

  it("carries the remaining four FAQ answers verbatim", () => {
    const faqs = byType("faq").sort((a, b) => a.order - b.order);
    expect(plain(faqs[0].answer)).toBe(
      "Uganda has extraordinary multimedia talent. The problem is finding it. Existing platforms like LinkedIn or Behance weren't built for this market - creators aren't consistently active on them, portfolios are scattered, and there's no reliable way to know who is genuinely professional. East Africa deserves better than a workaround. Genius is built specifically for this context: a single, trusted place where the talent that exists here becomes visible and accessible.",
    );
    expect(plain(faqs[1].answer)).toBe(
      "Genius is built and maintained by Kelele Collective - a non-profit on a mission to help Ugandan creatives thrive as professionals. The platform is made possible through volunteers, and partners who believe in that mission. For creatives, listing on Genius will always be free. For clients, searching the directory is free during the pilot phase.",
    );
    expect(plain(faqs[2].answer)).toBe(
      "Every creator on Genius goes through a manual review before their profile goes public. We check that the work is genuinely theirs, that it meets a professional standard, and that their listed skills match what they actually show. It's not automated. A real person looks at every application.",
    );
    expect(plain(faqs[4].answer)).toBe(
      "Yes - and that's the point. The only way to build something clients can trust is to hold a real standard. We don't verify everyone who applies, and we don't apologise for that. What we do commit to is being fair. Every application gets a proper review. If you're not verified, we strive to give you specific feedback.",
    );
  });

  it("keeps the /apply link inside the fourth FAQ answer", () => {
    const faq = byType("faq").find((f) => f.order === 3);
    const block = faq.answer[0];
    const link = block.markDefs.find((def) => def._type === "link");
    expect(link.href).toBe("/apply");
    const linked = block.children.find((child) => child.marks.includes(link._key));
    expect(linked.text).toBe("Apply as a Creative");
    expect(plain(faq.answer)).toContain(
      "Apply with your work. We'll review your portfolio",
    );
  });

  it("carries both team members with their initials and roles", () => {
    const team = byType("teamMember").sort((a, b) => a.order - b.order);
    expect(team).toHaveLength(2);
    expect(team[0]).toMatchObject({
      name: "Tobi Fluck",
      initials: "TF",
      role: "Founder and Product Lead. Motion designer based in Kampala.",
    });
    expect(team[1]).toMatchObject({
      name: "Toliva",
      initials: "T",
      role: "Engineering and architecture.",
    });
  });

  it("uses stable ids so re-running the migration cannot duplicate anything", () => {
    const ids = SEED_DOCUMENTS.map((doc) => doc._id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => typeof id === "string" && id.length > 0)).toBe(true);
  });
});
