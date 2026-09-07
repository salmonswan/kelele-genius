import Image from "next/image";
import { notFound } from "next/navigation";
import { RichText } from "@/components/content/rich-text";
import { sanityFetch } from "@/sanity/lib/fetch";
import { urlForImage } from "@/sanity/lib/image";
import { POST_QUERY } from "@/sanity/lib/queries";
import { TAG_POSTS } from "@/sanity/lib/tags";
import type { Post } from "@/types/content";

// See the About page for why this is force-dynamic rather than prerendered:
// ISR invalidation on publish did not work in this deployment, so each post
// reads Sanity's CDN fresh on every request instead.
export const dynamic = "force-dynamic";

// In this Next version route params arrive as a Promise and must be awaited.
type Props = { params: Promise<{ slug: string }> };

async function getPost(slug: string) {
  try {
    return await sanityFetch<Post | null>({
      query: POST_QUERY,
      params: { slug },
      tags: [TAG_POSTS],
    });
  } catch (error) {
    // A missing or unreachable dataset must read as "not found", not crash
    // this public page. Loud in the server log, quiet on screen.
    console.error(`Failed to fetch post "${slug}" from Sanity:`, error);
    return null;
  }
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) return { title: "Not found | Kelele Collective" };
  return {
    title: `${post.title} | Kelele Collective`,
    description: post.excerpt,
  };
}

export default async function PostPage({ params }: Props) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) notFound();

  const published = post.publishedAt
    ? new Date(post.publishedAt).toLocaleDateString("en-GB", {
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
      {published || post.authorName ? (
        <p className="mt-3 text-sm text-kelele-gray-mid">
          {[post.authorName, published].filter(Boolean).join(" - ")}
        </p>
      ) : null}

      {post.coverImage?.asset ? (
        <Image
          src={urlForImage(post.coverImage).width(1440).height(810).url()}
          alt={post.coverImage.alt ?? ""}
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
