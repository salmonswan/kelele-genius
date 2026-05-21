# Content Pages (About, Terms, Privacy) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the `/about` "Coming soon" stub with a real About page (intro, FAQ accordion, team section) and add `/terms` and `/privacy` legal pages, all using copy from the Genius concept document.

**Architecture:** Two new content components (`FaqAccordion` for the About FAQ, `LegalPage`/`LegalSection` for the legal pages) plus three pages in the existing `(public)` route group. All copy is stored as plain-string data and rendered via `{expression}` so no JSX-entity escaping is needed.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Tailwind v4, Base UI (`@base-ui/react/accordion`), lucide-react.

**Spec:** `docs/superpowers/specs/2026-05-21-content-pages-design.md`

**Refinement vs spec:** The spec described `LegalSection` as taking JSX children. This plan instead gives `LegalSection` a typed `blocks` prop so all legal copy lives as plain-string data. This keeps the copy verifiable against the source doc and avoids `react/no-unescaped-entities` lint issues from apostrophes in JSX text. `LegalPage` still takes `children` as specified.

**Verification model:** This codebase has no automated UI tests. Each task ends with `npx tsc --noEmit`. The final task adds `npm run build` and a manual browser pass.

**Project rules:** No em-dashes or en-dashes anywhere (the source doc uses them; convert every one to a hyphen). No Claude/AI/LLM references in commit messages. No Co-Authored-By lines.

---

### Task 1: LegalPage and LegalSection components

**Files:**
- Create: `src/components/content/legal-page.tsx`

- [ ] **Step 1: Create the file**

Write `src/components/content/legal-page.tsx`:

```tsx
export type LegalBlock = { p: string } | { ul: string[] };

export function LegalPage({
  title,
  lastUpdated,
  children,
}: {
  title: string;
  lastUpdated: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-[720px] px-6 py-16">
      <h1 className="font-heading font-bold text-3xl text-kelele-dark">
        {title}
      </h1>
      <p className="mt-1 text-sm text-kelele-gray-mid">
        Last updated: {lastUpdated}
      </p>
      <div className="mt-8 flex flex-col gap-6">{children}</div>
    </div>
  );
}

export function LegalSection({
  heading,
  blocks,
}: {
  heading: string;
  blocks: LegalBlock[];
}) {
  return (
    <section>
      <h2 className="font-heading font-semibold text-lg text-kelele-dark">
        {heading}
      </h2>
      <div className="mt-2 flex flex-col gap-2 text-sm text-kelele-gray-mid leading-relaxed">
        {blocks.map((block, i) =>
          "p" in block ? (
            <p key={i}>{block.p}</p>
          ) : (
            <ul key={i} className="list-disc pl-5 flex flex-col gap-1">
              {block.ul.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ),
        )}
      </div>
    </section>
  );
}
```

- [ ] **Step 2: Type-check**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 3: Commit**

```bash
cd /home/phi/Documents/zen314/2026/kelele_web_next
git add src/components/content/legal-page.tsx
git commit -m "Add LegalPage and LegalSection content components"
```

---

### Task 2: Terms and Conditions page

**Files:**
- Create: `src/app/(public)/terms/page.tsx`

- [ ] **Step 1: Create the file**

Write `src/app/(public)/terms/page.tsx`. Copy is verbatim from the concept doc with every em-dash converted to a hyphen and the doc's inconsistent "Ai-" normalized to "AI-":

```tsx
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
```

- [ ] **Step 2: Type-check**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 3: Commit**

```bash
cd /home/phi/Documents/zen314/2026/kelele_web_next
git add 'src/app/(public)/terms'
git commit -m "Add Terms and Conditions page"
```

---

### Task 3: Privacy Policy page

**Files:**
- Create: `src/app/(public)/privacy/page.tsx`

- [ ] **Step 1: Create the file**

Write `src/app/(public)/privacy/page.tsx`. Copy is verbatim from the concept doc with every em-dash converted to a hyphen. The bracketed placeholders in section 5 (`[hosting provider]`, `[analytics tool]`) are intentional in the source doc and kept verbatim:

```tsx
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
```

- [ ] **Step 2: Type-check**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 3: Commit**

```bash
cd /home/phi/Documents/zen314/2026/kelele_web_next
git add 'src/app/(public)/privacy'
git commit -m "Add Privacy Policy page"
```

---

### Task 4: FaqAccordion component

**Files:**
- Create: `src/components/about/faq-accordion.tsx`

- [ ] **Step 1: Create the file**

Write `src/components/about/faq-accordion.tsx`:

```tsx
"use client";

import type { ReactNode } from "react";
import { Accordion } from "@base-ui/react/accordion";
import { ChevronDown } from "lucide-react";

export interface FaqItem {
  question: string;
  answer: ReactNode;
}

export function FaqAccordion({ items }: { items: FaqItem[] }) {
  return (
    <Accordion.Root className="mt-4 border-t border-kelele-gray-border">
      {items.map((item) => (
        <Accordion.Item
          key={item.question}
          className="border-b border-kelele-gray-border"
        >
          <Accordion.Header>
            <Accordion.Trigger className="group flex w-full items-center justify-between gap-4 py-4 text-left font-heading font-semibold text-kelele-dark">
              <span>{item.question}</span>
              <ChevronDown
                size={18}
                className="shrink-0 text-kelele-gray-mid transition-transform duration-200 group-data-[panel-open]:rotate-180"
              />
            </Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Panel className="text-sm text-kelele-gray-mid leading-relaxed">
            <div className="pb-4">{item.answer}</div>
          </Accordion.Panel>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  );
}
```

This uses `@base-ui/react/accordion`, the same library family already wrapped by `src/components/ui/dropdown-menu.tsx`. The package directory `node_modules/@base-ui/react/accordion` is confirmed present.

- [ ] **Step 2: Type-check**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npx tsc --noEmit`
Expected: zero errors.

If the Base UI Accordion subcomponent names (`Accordion.Root`, `Accordion.Item`, `Accordion.Header`, `Accordion.Trigger`, `Accordion.Panel`) or props do not type-check, report BLOCKED with the full tsc output. Do NOT improvise a different accordion implementation.

- [ ] **Step 3: Commit**

```bash
cd /home/phi/Documents/zen314/2026/kelele_web_next
git add src/components/about/faq-accordion.tsx
git commit -m "Add FaqAccordion component"
```

---

### Task 5: About page

**Files:**
- Modify: `src/app/(public)/about/page.tsx` (full rewrite of the stub)

- [ ] **Step 1: Replace the file**

Write `src/app/(public)/about/page.tsx`. FAQ copy is verbatim from the concept doc with em-dashes converted to hyphens:

```tsx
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
```

- [ ] **Step 2: Type-check**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 3: Commit**

```bash
cd /home/phi/Documents/zen314/2026/kelele_web_next
git add 'src/app/(public)/about/page.tsx'
git commit -m "Build out About page with intro, FAQ, and team section"
```

---

### Task 6: Final verification

**Files:** none (verification only)

- [ ] **Step 1: Full type check**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 2: Em-dash scan**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && grep -rn '—\|–' src/app/\(public\) src/components/content src/components/about`
Expected: no output (zero matches).

If any match is found, replace the em/en dash with a hyphen in that file, re-run, then commit the fix with message "Remove em-dashes from content pages".

- [ ] **Step 3: Production build**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npm run build`
Expected: build succeeds. `/about`, `/terms`, `/privacy` all appear in the route list as static (`○`) routes.

- [ ] **Step 4: Manual browser pass**

Run: `cd /home/phi/Documents/zen314/2026/kelele_web_next && npm run dev`

While signed out, verify:
1. `/about` renders: headline, intro paragraph, "Frequently asked questions" with 5 collapsible rows, "Who is behind Genius?" with two cards (TF / T initials avatars).
2. Clicking a FAQ row expands and collapses it. The chevron rotates.
3. In the "How do I get a Genius profile?" answer, the "Apply as a Creative" link navigates to `/apply`.
4. `/terms` renders the full Terms page: intro blurb plus 12 numbered sections.
5. `/privacy` renders the full Privacy page: intro blurb plus 11 numbered sections.
6. None of `/about`, `/terms`, `/privacy` redirect to `/login`.
7. The TopNav "About" link highlights as active on `/about`.

- [ ] **Step 5: No commit needed (verification only)**

---

## Deployment (after plan complete)

Once all tasks pass and the work is reviewed:

1. Merge the feature branch to `main` and push.
2. Deploy to Contabo:
   ```bash
   rsync -avz --delete --exclude='node_modules' --exclude='.next' --exclude='.env*' --exclude='.git' \
     /home/phi/Documents/zen314/2026/kelele_web_next/ \
     root@144.91.109.129:/root/kelele_web_next/
   ssh root@144.91.109.129 'cd /root/kelele_web_next && docker build --no-cache -t kelele-web-next:latest .'
   ssh root@144.91.109.129 'docker stop kelele-web-next && docker rm kelele-web-next && docker run -d --name kelele-web-next -p 8003:3000 --restart unless-stopped -v /root/kelele-genius-sa.json:/app/kelele-genius-sa.json:ro -e FIREBASE_SERVICE_ACCOUNT_PATH=/app/kelele-genius-sa.json kelele-web-next:latest'
   ```
3. Smoke test: `curl -s -o /dev/null -w "%{http_code}\n" https://kelele.zen314.com/terms` (expect 200), same for `/privacy` and `/about`.
