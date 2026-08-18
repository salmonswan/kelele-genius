import { PostCard } from "@/components/blog/post-card";
import { sanityFetch } from "@/sanity/lib/fetch";
import { POSTS_QUERY } from "@/sanity/lib/queries";
import { TAG_POSTS } from "@/sanity/lib/tags";
import type { PostListItem } from "@/types/content";

export const metadata = {
  title: "Blog | Kelele Collective",
};

async function getPosts(): Promise<PostListItem[]> {
  try {
    return await sanityFetch<PostListItem[]>({
      query: POSTS_QUERY,
      tags: [TAG_POSTS],
    });
  } catch (error) {
    // A missing or unreachable dataset must render the empty state, not
    // crash this public page. Loud in the server log, quiet on screen.
    console.error("Failed to fetch posts from Sanity:", error);
    return [];
  }
}

export default async function BlogPage() {
  const posts = await getPosts();

  return (
    <div className="mx-auto max-w-[720px] px-6 py-16">
      <h1 className="font-heading font-bold text-3xl text-kelele-dark">Blog</h1>

      {posts.length === 0 ? (
        <p className="mt-4 text-kelele-gray-mid leading-relaxed">
          No posts yet.
        </p>
      ) : (
        <div className="mt-8 flex flex-col gap-6">
          {posts.map((post) => (
            <PostCard key={post._id} post={post} />
          ))}
        </div>
      )}
    </div>
  );
}
