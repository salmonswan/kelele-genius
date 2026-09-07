import { FaqAccordion, type FaqItem } from "@/components/about/faq-accordion";
import { RichText } from "@/components/content/rich-text";
import { isProductionBuildPhase, sanityFetch } from "@/sanity/lib/fetch";
import { ABOUT_QUERY } from "@/sanity/lib/queries";
import { TAG_ABOUT } from "@/sanity/lib/tags";
import type { AboutContent } from "@/types/content";

// This route renders per request rather than being prerendered with tagged
// revalidation. See README's "How publishing reaches the live site" for why:
// tag invalidation itself works, but the published fetch reads Sanity's
// eventually-consistent CDN, and a re-render triggered right after a publish
// can refetch and cache a stale value for a full hour. Rendering per request
// sidesteps that race, and at this site's traffic stays well within the free
// plan's CDN request quota.
export const dynamic = "force-dynamic";

// Unlike the blog, an About page with no heading, no intro, no FAQ and no
// team is never a legitimate state - an editor simply not having published
// yet still leaves the aboutPage document with its heading and intro set.
// Reaching this only happens when Sanity itself could not be reached (missing
// dataset, outage), so it is kept apart from a normal empty result and given
// its own message rather than silently rendering a blank page.
async function getAboutContent(): Promise<AboutContent | null> {
  try {
    return await sanityFetch<AboutContent>({
      query: ABOUT_QUERY,
      tags: [TAG_ABOUT],
    });
  } catch (error) {
    // During the build's initial static generation there is no previously
    // built page to fall back to, so swallowing this would bake the
    // unavailable message into the static HTML and ship it, permanently,
    // until source changes force a rebuild. Fail the build instead: it stops
    // the deploy and leaves whatever was last built running. At runtime the
    // fallback below is safe because Next keeps serving the last good page
    // on a revalidation failure.
    if (isProductionBuildPhase()) {
      throw error;
    }
    console.error("Failed to fetch About content from Sanity:", error);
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

  const { heading, intro, faqs, team } = content;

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

      <div className="mt-4 text-kelele-gray-mid">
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

      {team.length > 0 ? (
        <>
          <h2 className="mt-12 font-heading font-bold text-2xl text-kelele-dark">
            Who is behind Genius?
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {team.map((member) => (
              <div
                key={member._id}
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
        </>
      ) : null}
    </div>
  );
}
