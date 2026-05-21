import Link from "next/link";
import { FaqAccordion, type FaqItem } from "@/components/about/faq-accordion";

const INTRO_PARAGRAPH =
  "We provide independently verified profiles of amazing Ugandan multimedia creators. Kelele Collective acts as a trusted intermediary, opening up our network to recommend the right creators for the job at hand. Proudly Ugandan.";

const FAQ_ITEMS: FaqItem[] = [
  {
    question: "Why does Uganda need a dedicated creators platform?",
    answer:
      "Uganda has extraordinary multimedia talent. The problem is finding it. Existing platforms like LinkedIn or Behance weren't built for this market - creators aren't consistently active on them, portfolios are scattered, and there's no reliable way to know who is genuinely professional. East Africa deserves better than a workaround. Genius is built specifically for this context: a single, trusted place where the talent that exists here becomes visible and accessible.",
  },
  {
    question: "Is Genius a free service?",
    answer:
      "Genius is built and maintained by Kelele Collective - a non-profit on a mission to help Ugandan creatives thrive as professionals. The platform is made possible through volunteers, and partners who believe in that mission. For creatives, listing on Genius will always be free. For clients, searching the directory is free during the pilot phase.",
  },
  {
    question: "How do you verify creators?",
    answer:
      "Every creator on Genius goes through a manual review before their profile goes public. We check that the work is genuinely theirs, that it meets a professional standard, and that their listed skills match what they actually show. It's not automated. A real person looks at every application.",
  },
  {
    question: "How do I get a Genius profile?",
    answer: (
      <>
        {"Apply with your work. We'll review your portfolio against our verification criteria and come back to you with a decision - or with specific feedback on what to improve. If approved, your profile goes live. If not, you'll know exactly why and what to do next. "}
        <Link
          href="/apply"
          className="text-kelele-pink font-medium hover:underline"
        >
          Apply as a Creative
        </Link>
      </>
    ),
  },
  {
    question: "Is it hard to get verified?",
    answer:
      "Yes - and that's the point. The only way to build something clients can trust is to hold a real standard. We don't verify everyone who applies, and we don't apologise for that. What we do commit to is being fair. Every application gets a proper review. If you're not verified, we strive to give you specific feedback.",
  },
];

const TEAM = [
  {
    name: "Tobi Fluck",
    initials: "TF",
    role: "Founder and Product Lead. Motion designer based in Kampala.",
  },
  {
    name: "Toliva",
    initials: "T",
    role: "Engineering and architecture.",
  },
];

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-[720px] px-6 py-16">
      <h1 className="font-heading font-bold text-3xl text-kelele-dark leading-tight">
        The Genius Platform for Discovering Verified Creatives in Uganda with
        Ease.
      </h1>
      <p className="mt-4 text-kelele-gray-mid leading-relaxed">
        {INTRO_PARAGRAPH}
      </p>

      <h2 className="mt-12 font-heading font-bold text-2xl text-kelele-dark">
        Frequently asked questions
      </h2>
      <FaqAccordion items={FAQ_ITEMS} />

      <h2 className="mt-12 font-heading font-bold text-2xl text-kelele-dark">
        Who is behind Genius?
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {TEAM.map((member) => (
          <div
            key={member.name}
            className="flex flex-col items-center text-center bg-white rounded-2xl border border-kelele-gray-border p-6"
          >
            <div className="w-16 h-16 rounded-full bg-kelele-pink text-white flex items-center justify-center font-heading font-bold text-lg">
              {member.initials}
            </div>
            <div className="mt-3 font-heading font-semibold text-kelele-dark">
              {member.name}
            </div>
            <div className="mt-1 text-sm text-kelele-gray-mid leading-relaxed">
              {member.role}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
