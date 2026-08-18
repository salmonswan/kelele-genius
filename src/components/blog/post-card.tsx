import Image from "next/image";
import Link from "next/link";
import { urlForImage } from "@/sanity/lib/image";
import type { PostListItem } from "@/types/content";

function formatDate(value: string | undefined) {
  if (!value) return null;
  // Kampala is the audience. Render in their timezone, never as raw UTC.
  return new Date(value).toLocaleDateString("en-GB", {
    timeZone: "Africa/Kampala",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function PostCard({ post }: { post: PostListItem }) {
  const published = formatDate(post.publishedAt);

  return (
    <Link
      href={`/blog/${post.slug}`}
      className="block overflow-hidden rounded-2xl border border-kelele-gray-border bg-white transition-shadow hover:shadow-md"
    >
      {post.coverImage?.asset ? (
        <Image
          src={urlForImage(post.coverImage).width(1200).height(630).url()}
          alt={post.coverImage.alt ?? ""}
          width={1200}
          height={630}
          className="h-48 w-full object-cover"
        />
      ) : null}
      <div className="p-6">
        <h2 className="font-heading font-semibold text-lg text-kelele-dark">{post.title}</h2>
        {post.excerpt ? (
          <p className="mt-2 text-sm text-kelele-gray-mid leading-relaxed">{post.excerpt}</p>
        ) : null}
        {published || post.authorName ? (
          <p className="mt-3 text-xs text-kelele-gray-mid">
            {[post.authorName, published].filter(Boolean).join(" - ")}
          </p>
        ) : null}
      </div>
    </Link>
  );
}
