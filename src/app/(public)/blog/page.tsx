import { PostCard } from "@/components/blog/post-card";
import { cmsFetch, isProductionBuildPhase } from "@/cms/fetch";
import { POSTS_QUERY } from "@/cms/queries";
import { TAG_POSTS } from "@/cms/tags";
import type { PostListItem } from "@/types/content";

export const metadata = {
  title: "Blog | Kelele Collective",
};

// See the About page for why this is force-dynamic rather than prerendered.
export const dynamic = "force-dynamic";

// null means the fetch failed and nothing is known; [] means the CMS was
// reached and genuinely has no posts. Collapsing those into one empty state
// makes an outage indistinguishable from a quiet blog.
async function getPosts(): Promise<PostListItem[] | null> {
  try {
    return await cmsFetch<PostListItem[]>({ query: POSTS_QUERY, tags: [TAG_POSTS] });
  } catch (error) {
    // See the About page's getAboutContent for why build-time failures must
    // fail the build rather than get caught here.
    if (isProductionBuildPhase()) {
      throw error;
    }
    console.error("Failed to fetch posts from the CMS:", error);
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
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      )}
    </div>
  );
}
