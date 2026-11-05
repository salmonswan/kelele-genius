import { FaqAccordion, type FaqItem } from "@/components/about/faq-accordion";
import Image from "next/image";
import { ImageErrorGuard } from "@/components/content/image-error-guard";
import { RichText } from "@/components/content/rich-text";
import { assetUrl } from "@/cms/env";
import { cmsFetch, isProductionBuildPhase } from "@/cms/fetch";
import { ABOUT_PAGE_QUERY, FAQ_QUERY, TEAM_QUERY } from "@/cms/queries";
import { TAG_ABOUT } from "@/cms/tags";
import type { AboutContent, AboutPage, FaqEntry, TeamMember } from "@/types/content";

// This route renders per request rather than being prerendered with tagged
// revalidation. See README's "How publishing reaches the live site". The
// reasoning was first written about Sanity's CDN and the conclusion holds for
// Directus: reading fresh on every request is what makes a publish show up on
// the very next load, and this site's traffic makes that cheap.
export const dynamic = "force-dynamic";

// Unlike the blog, an About page with no heading, no intro, no FAQ and no team
// is never a legitimate state. Reaching this only happens when Directus could
// not be reached, so it is kept apart from a normal empty result and given its
// own message rather than silently rendering a blank page.
async function getAboutContent(): Promise<AboutContent | null> {
  try {
    // Three reads rather than one query, run together. They go to our
    // own server, so the extra two cost nothing that matters.
    const [page, faqs, team] = await Promise.all([
      cmsFetch<AboutPage>({ query: ABOUT_PAGE_QUERY, tags: [TAG_ABOUT] }),
      cmsFetch<FaqEntry[]>({ query: FAQ_QUERY, tags: [TAG_ABOUT] }),
      cmsFetch<TeamMember[]>({ query: TEAM_QUERY, tags: [TAG_ABOUT] }),
    ]);
    return { page, faqs, team };
  } catch (error) {
    // During the build's initial static generation there is no previously
    // built page to fall back to, so swallowing this would bake the
    // unavailable message into the static HTML and ship it until source
    // changes force a rebuild. Fail the build instead.
    if (isProductionBuildPhase()) {
      throw error;
    }
    console.error("Failed to fetch About content from the CMS:", error);
    return null;
  }
}

export default async function AboutPage() {
  const content = await getAboutContent();

  if (!content) {
    return (
      <div className="mx-auto max-w-[720px] px-6 py-16">
        <p className="text-kelele-gray-mid leading-relaxed">
          This page is temporarily unavailable. Please check back soon.
        </p>
      </div>
    );
  }

  const { page, faqs, team } = content;
  const heading = page?.heading ?? null;
  const intro = page?.intro ?? null;
  const teamImage = page?.team_image ?? null;

  // FaqAccordion takes a ReactNode answer, so the rendered rich text is handed
  // straight to it and the accordion itself needs no change.
  const items: FaqItem[] = faqs.map((entry) => ({
    question: entry.question,
    answer: <RichText value={entry.answer} />,
  }));

  return (
    <div className="mx-auto max-w-[720px] px-6 py-16">
      {heading ? (
        <h1 className="font-heading font-bold text-3xl text-kelele-dark leading-tight">
          {heading}
        </h1>
      ) : null}

      <div className="mt-4 text-kelele-gray-text">
        <RichText value={intro} />
      </div>

      {items.length > 0 ? (
        <>
          <h2 className="mt-12 font-heading font-bold text-2xl text-kelele-dark">
            Frequently asked questions
          </h2>
          <FaqAccordion items={items} />
        </>
      ) : null}

      {teamImage || team.length > 0 ? (
        <>
          <h2 className="mt-12 font-heading font-bold text-2xl text-kelele-dark">
            Who is behind Genius?
          </h2>
          {teamImage ? (
            // The team picture replaces the cards. The cards stay only until
            // a picture is set, so the section is never empty. ImageErrorGuard
            // hides the picture if its file has gone rather than leaving a
            // broken frame. A picture with no recorded size is drawn at 4:3
            // until it loads.
            <ImageErrorGuard>
              <Image
                src={assetUrl(teamImage.id)}
                alt={page?.team_image_alt ?? ""}
                width={teamImage.width ?? 1600}
                height={teamImage.height ?? 1200}
                sizes="(min-width: 768px) 672px, 100vw"
                className="mt-4 h-auto w-full rounded-2xl"
              />
            </ImageErrorGuard>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {team.map((member) => (
                <div
                  key={member.id}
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
          )}
        </>
      ) : null}
    </div>
  );
}
