import { LegalPage, LegalSection, type LegalBlock } from "@/components/content/legal-page";

const INTRO =
  "Summary: Genius is a free, verified directory of Ugandan multimedia creatives. If you're a creative, your work must be genuinely yours and meet our quality standard. If you're a client, use the platform to find people for real projects - nothing else. We connect people; what happens after is between you and them. Be honest, be fair, and we'll all get along fine.";

const SECTIONS: { heading: string; blocks: LegalBlock[] }[] = [
  {
    heading: "1. Who We Are",
    blocks: [
      {
        p: "Genius is operated by Kelele Collective, a registered non-profit in Uganda, on a mission to help Ugandan creatives thrive as professionals.",
      },
      { p: "By using Genius, you agree to these terms." },
    ],
  },
  {
    heading: "2. Who These Terms Apply To",
    blocks: [
      { p: "Everyone who uses Genius - creatives, clients, and visitors." },
    ],
  },
  {
    heading: "3. Your Account",
    blocks: [
      {
        p: "Give accurate information when you sign up and keep it current. You're responsible for your login and everything that happens under your account. We can suspend or close accounts that violate these terms.",
      },
    ],
  },
  {
    heading: "4. Creative Profiles & Verification",
    blocks: [
      {
        p: "Every application is reviewed manually. Approval is at our discretion - we don't guarantee any application will be accepted. By submitting your profile, you confirm that:",
      },
      {
        ul: [
          "The work you submit is genuinely yours",
          "Your listed skills and experience are accurate",
          "Your contact details are current",
        ],
      },
      {
        p: "AI-generated work is permitted on Genius. AI-generated or AI-enhanced work has to be labelled as such. Subject to our Vetting Criteria. [Link - coming soon]",
      },
      {
        p: "If you're not approved, we'll tell you exactly why and what to do next. You can reapply after a certain time-frame that will be communicated to you.",
      },
      {
        p: "We can remove or suspend any profile at any time if information is found to be inaccurate, misleading, or in breach of these terms.",
      },
    ],
  },
  {
    heading: "5. Your Content",
    blocks: [
      {
        p: "You own your work. By submitting portfolio content, you give Kelele Collective a non-exclusive licence to display it on Genius to showcase your profile, and to use it in promotional materials for the Genius platform - for example in social media posts, articles, or campaign visuals. We will always credit you when we do.",
      },
      {
        p: "We won't use your work for any other purpose without asking directly.",
      },
    ],
  },
  {
    heading: "6. For Clients",
    blocks: [
      {
        p: "Use Genius to find creatives for genuine projects. You must not:",
      },
      {
        ul: [
          "Scrape or bulk-export data",
          "Send unsolicited mass messages",
          "Use contact details for anything other than direct project enquiries",
        ],
      },
      {
        p: "Any agreement, contract, or payment between you and a creative is entirely between the two of you. Genius is not part of that transaction and takes no responsibility for its outcome.",
      },
    ],
  },
  {
    heading: "7. What We're Not Responsible For",
    blocks: [
      {
        p: "We connect people - we don't manage what happens next. We are not liable for disputes, losses, or damages arising from contact made through Genius. We do our best to keep the platform accurate and available, but we don't guarantee uninterrupted access or that every profile is current at all times.",
      },
    ],
  },
  {
    heading: "8. Misuse",
    blocks: [
      {
        p: "Don't deceive, harass, or harm others. Don't submit false information or attempt to manipulate the verification process. We can remove your account without notice for serious or repeated violations.",
      },
    ],
  },
  {
    heading: "9. Data & Privacy",
    blocks: [
      {
        p: "We collect and use personal data to operate Genius, in compliance with the Uganda Data Protection and Privacy Act 2019. Full details are in our Privacy Policy, which forms part of these terms.",
      },
    ],
  },
  {
    heading: "10. Changes to These Terms",
    blocks: [
      {
        p: "We may update these terms as the platform evolves. We'll notify you of significant changes. Continued use of Genius after changes are published means you accept the updated terms.",
      },
    ],
  },
  {
    heading: "11. Governing Law",
    blocks: [{ p: "These terms are governed by the laws of Uganda." }],
  },
  {
    heading: "12. Contact",
    blocks: [{ p: "Questions? Reach us at genius@kelelecollective.org" }],
  },
];

export default function TermsPage() {
  return (
    <LegalPage title="Terms and Conditions" lastUpdated="April 2026">
      <p className="text-sm italic text-kelele-gray-mid leading-relaxed">
        {INTRO}
      </p>
      {SECTIONS.map((section) => (
        <LegalSection
          key={section.heading}
          heading={section.heading}
          blocks={section.blocks}
        />
      ))}
    </LegalPage>
  );
}
