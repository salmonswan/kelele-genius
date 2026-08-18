// The About page copy as it stood before the CMS, ported verbatim. Ids are
// deterministic so `createOrReplace` is idempotent: running the migration
// twice updates the same eight documents rather than duplicating them.

const block = (key, text, markDefs = [], children = null) => ({
  _type: "block",
  _key: key,
  style: "normal",
  markDefs,
  children: children ?? [{ _type: "span", _key: `${key}-s1`, text, marks: [] }],
});

const FAQ_4_LINK_KEY = "faq4-link";

export const SEED_DOCUMENTS = [
  {
    _id: "aboutPage",
    _type: "aboutPage",
    heading:
      "The Genius Platform for Discovering Verified Creatives in Uganda with Ease.",
    intro: [
      block(
        "about-intro",
        "We provide independently verified profiles of amazing Ugandan multimedia creators. Kelele Collective acts as a trusted intermediary, opening up our network to recommend the right creators for the job at hand. Proudly Ugandan.",
      ),
    ],
  },
  {
    _id: "faq-why-uganda",
    _type: "faq",
    order: 0,
    question: "Why does Uganda need a dedicated creators platform?",
    answer: [
      block(
        "faq0-b1",
        "Uganda has extraordinary multimedia talent. The problem is finding it. Existing platforms like LinkedIn or Behance weren't built for this market - creators aren't consistently active on them, portfolios are scattered, and there's no reliable way to know who is genuinely professional. East Africa deserves better than a workaround. Genius is built specifically for this context: a single, trusted place where the talent that exists here becomes visible and accessible.",
      ),
    ],
  },
  {
    _id: "faq-free-service",
    _type: "faq",
    order: 1,
    question: "Is Genius a free service?",
    answer: [
      block(
        "faq1-b1",
        "Genius is built and maintained by Kelele Collective - a non-profit on a mission to help Ugandan creatives thrive as professionals. The platform is made possible through volunteers, and partners who believe in that mission. For creatives, listing on Genius will always be free. For clients, searching the directory is free during the pilot phase.",
      ),
    ],
  },
  {
    _id: "faq-verify-creators",
    _type: "faq",
    order: 2,
    question: "How do you verify creators?",
    answer: [
      block(
        "faq2-b1",
        "Every creator on Genius goes through a manual review before their profile goes public. We check that the work is genuinely theirs, that it meets a professional standard, and that their listed skills match what they actually show. It's not automated. A real person looks at every application.",
      ),
    ],
  },
  {
    _id: "faq-get-a-profile",
    _type: "faq",
    order: 3,
    question: "How do I get a Genius profile?",
    answer: [
      block(
        "faq3-b1",
        "",
        [{ _type: "link", _key: FAQ_4_LINK_KEY, href: "/apply" }],
        [
          {
            _type: "span",
            _key: "faq3-b1-s1",
            marks: [],
            text: "Apply with your work. We'll review your portfolio against our verification criteria and come back to you with a decision - or with specific feedback on what to improve. If approved, your profile goes live. If not, you'll know exactly why and what to do next. ",
          },
          {
            _type: "span",
            _key: "faq3-b1-s2",
            marks: [FAQ_4_LINK_KEY],
            text: "Apply as a Creative",
          },
        ],
      ),
    ],
  },
  {
    _id: "faq-hard-to-verify",
    _type: "faq",
    order: 4,
    question: "Is it hard to get verified?",
    answer: [
      block(
        "faq4-b1",
        "Yes - and that's the point. The only way to build something clients can trust is to hold a real standard. We don't verify everyone who applies, and we don't apologise for that. What we do commit to is being fair. Every application gets a proper review. If you're not verified, we strive to give you specific feedback.",
      ),
    ],
  },
  {
    _id: "team-tobi-fluck",
    _type: "teamMember",
    order: 0,
    name: "Tobi Fluck",
    initials: "TF",
    role: "Founder and Product Lead. Motion designer based in Kampala.",
  },
  {
    _id: "team-toliva",
    _type: "teamMember",
    order: 1,
    name: "Toliva",
    initials: "T",
    role: "Engineering and architecture.",
  },
];
