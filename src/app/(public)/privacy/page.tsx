import { LegalPage, LegalSection, type LegalBlock } from "@/components/content/legal-page";

const INTRO =
  "In plain English: We collect only what we need to run Genius. We don't sell your data. We don't share it unless we have to. You can ask us to update or delete your information at any time.";

const SECTIONS: { heading: string; blocks: LegalBlock[] }[] = [
  {
    heading: "1. Who We Are",
    blocks: [
      {
        p: "Genius is operated by Kelele Collective, a registered non-profit in Uganda. We are the data controller for all personal information collected through this platform.",
      },
      { p: "Contact: genius@kelelecollective.org" },
    ],
  },
  {
    heading: "2. What Data We Collect",
    blocks: [
      { p: "From creatives - profile information:" },
      {
        ul: [
          "Personal details: name, location, contact information, and social media links",
          "Professional information: skills, disciplines, specialisations, experience, software, and services",
          "Portfolio content: profile picture, images, videos, and project uploads",
        ],
      },
      { p: "From creatives - application purposes (not public):" },
      {
        ul: [
          "Supporting materials: references, certificates, and comments",
          "Submission confirmation and how they heard about the platform",
        ],
      },
      { p: "From clients:" },
      { ul: ["Name, contact details, and account activity"] },
      { p: "From all visitors:" },
      {
        ul: [
          "Basic analytics: page views, device type, general location, and referral source - collected anonymously and in aggregate",
        ],
      },
    ],
  },
  {
    heading: "3. Why We Collect It",
    blocks: [
      {
        ul: [
          "To operate and maintain the Genius platform",
          "To review and verify creative applications",
          "To display approved creative profiles to clients",
          "To communicate with you about your account or application",
          "To understand how the platform is being used and improve it",
        ],
      },
    ],
  },
  {
    heading: "4. Legal Basis for Processing",
    blocks: [
      { p: "We process your data on the basis of:" },
      {
        ul: [
          "Consent - when you create an account or submit an application",
          "Legitimate interest - to operate a functional, trustworthy platform",
          "Legal obligation - where required by Ugandan law",
        ],
      },
      {
        p: "We comply with the Uganda Data Protection and Privacy Act 2019.",
      },
    ],
  },
  {
    heading: "5. Who We Share Data With",
    blocks: [
      { p: "We do not sell your data. Ever." },
      {
        p: "We use a small number of third-party tools to host and operate the platform (tools to be specified: [hosting provider], [analytics tool]). These providers may process your data on our behalf, under strict terms. We do not share your personal information with partners, sponsors, or any other third party for their own use.",
      },
    ],
  },
  {
    heading: "6. How Long We Keep Your Data",
    blocks: [
      {
        ul: [
          "Active profiles: retained for as long as your profile is listed on Genius",
          "Inactive accounts: retained until you request deletion",
          "Rejected applications: retained for 12 months from the date of review, then deleted",
          "Basic analytics data: retained in anonymous, aggregate form",
        ],
      },
      {
        p: "If you want your data deleted, contact us and we'll handle it promptly - except where retention is necessary for legitimate operational reasons, such as the application history noted above.",
      },
    ],
  },
  {
    heading: "7. Your Rights",
    blocks: [
      {
        p: "Under the Uganda Data Protection and Privacy Act 2019, you have the right to:",
      },
      {
        ul: [
          "Access the personal data we hold about you",
          "Request corrections to inaccurate information",
          "Request deletion of your data",
          "Withdraw consent at any time",
        ],
      },
      {
        p: "Withdrawing consent may result in your profile being removed from the platform.",
      },
      {
        p: "To exercise any of these rights, contact us at genius@kelelecollective.org. We'll respond within 30 days.",
      },
    ],
  },
  {
    heading: "8. Cookies",
    blocks: [
      {
        p: "Genius uses essential cookies only - to keep you logged in and maintain your session. We do not use advertising or tracking cookies.",
      },
      {
        p: "You can disable cookies in your browser settings, but this may affect how the platform functions.",
      },
    ],
  },
  {
    heading: "9. Data Security",
    blocks: [
      {
        p: "We take reasonable technical measures to protect your data from unauthorised access, loss, or misuse. In the event of a data breach that affects your personal information, we will notify you promptly.",
      },
    ],
  },
  {
    heading: "10. Changes to This Policy",
    blocks: [
      {
        p: "We may update this policy as the platform evolves. We'll notify you of any significant changes. Continued use of Genius after changes are published means you accept the updated policy.",
      },
    ],
  },
  {
    heading: "11. Contact",
    blocks: [
      {
        p: "Questions about your data or this policy? Reach us at genius@kelelecollective.org",
      },
    ],
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" lastUpdated="April 2026">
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
