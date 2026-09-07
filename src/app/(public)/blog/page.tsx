import { PostCard } from "@/components/blog/post-card";
import { isProductionBuildPhase, sanityFetch } from "@/sanity/lib/fetch";
import { POSTS_QUERY } from "@/sanity/lib/queries";
import { TAG_POSTS } from "@/sanity/lib/tags";
import type { PostListItem } from "@/types/content";

export const metadata = {
  title: "Blog | Kelele Collective",
};

// See the About page for why this is force-dynamic rather than prerendered:
// ISR invalidation on publish did not work in this deployment, so the index
// reads Sanity's CDN fresh on every request instead.
export const dynamic = "force-dynamic";

// null means the fetch failed and nothing is known; [] means Sanity was
// reached and genuinely has no posts. Collapsing those into one empty state
// (as before) makes an outage indistinguishable from a quiet blog - see the
// About page for the same distinction.
async function getPosts(): Promise<PostListItem[] | null> {
  try {
    return await sanityFetch<PostListItem[]>({
      query: POSTS_QUERY,
      tags: [TAG_POSTS],
    });
  } catch (error) {
    // See the About page's getAboutContent for why build-time failures must
    // fail the build rather than get caught here.
    if (isProductionBuildPhase()) {
      throw error;
    }
    console.error("Failed to fetch posts from Sanity:", error);
    return null;
  }
}

export default async function BlogPage() {
  const posts = await getPosts();

  return (
    <div className="mx-auto max-w-[720px] px-6 py-16">
      <h1 className="font-heading font-bold text-3xl text-kelele-dark">Blog</h1>

      {posts === null ? (
        <p className="mt-4 text-kelele-gray-mid leading-relaxed">
          This page is temporarily unavailable. Please check back soon.
        </p>
      ) : posts.length === 0 ? (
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
