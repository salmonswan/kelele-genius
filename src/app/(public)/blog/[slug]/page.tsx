import Image from "next/image";
import { notFound } from "next/navigation";
import { RichText } from "@/components/content/rich-text";
import { assetUrl } from "@/cms/env";
import { cmsFetch } from "@/cms/fetch";
import { postQuery } from "@/cms/queries";
import { TAG_POSTS } from "@/cms/tags";
import type { Post } from "@/types/content";

// See the About page for why this is force-dynamic rather than prerendered.
export const dynamic = "force-dynamic";

// In this Next version route params arrive as a Promise and must be awaited.
type Props = { params: Promise<{ slug: string }> };

// undefined means the fetch threw and nothing is known about this slug; null
// means the CMS was reached and genuinely has no post at that slug. Collapsing
// those into one 404 turns an outage into a real post reading as deleted,
// which also invites a search engine to de-index it.
async function getPost(slug: string): Promise<Post | null | undefined> {
  try {
    // Directus answers a filtered read with a list, even when the filter can
    // match only one row, so the first element is the post or there is none.
    const posts = await cmsFetch<Post[]>({ query: postQuery(slug), tags: [TAG_POSTS] });
    return posts[0] ?? null;
  } catch (error) {
    console.error(`Failed to fetch post "${slug}" from the CMS:`, error);
    return undefined;
  }
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (post === undefined) return { title: "Kelele Collective" };
  if (!post) return { title: "Not found | Kelele Collective" };
  return {
    title: `${post.title} | Kelele Collective`,
    description: post.excerpt,
  };
}

export default async function PostPage({ params }: Props) {
  const { slug } = await params;
  const post = await getPost(slug);

  if (post === undefined) {
    return (
      <div className="mx-auto max-w-[720px] px-6 py-16">
        <p className="text-kelele-gray-mid leading-relaxed">
          This page is temporarily unavailable. Please check back soon.
        </p>
      </div>
    );
  }

  if (!post) notFound();

  const published = post.published_at
    ? new Date(post.published_at).toLocaleDateString("en-GB", {
        timeZone: "Africa/Kampala",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;

  return (
    <article className="mx-auto max-w-[720px] px-6 py-16">
      <h1 className="font-heading font-bold text-3xl text-kelele-dark leading-tight">
        {post.title}
      </h1>
      {published || post.author_name ? (
        <p className="mt-3 text-sm text-kelele-gray-mid">
          {[post.author_name, published].filter(Boolean).join(" - ")}
        </p>
      ) : null}

      {post.cover_image ? (
        <Image
          src={assetUrl(post.cover_image)}
          alt={post.cover_image_alt ?? ""}
          width={1440}
          height={810}
          className="mt-8 h-auto w-full rounded-2xl"
          priority
        />
      ) : null}

      <div className="mt-8 text-kelele-gray-mid">
        <RichText value={post.body} />
      </div>
    </article>
  );
}
