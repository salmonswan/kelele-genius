import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { pathsForCollection, tagsForCollection } from "@/cms/tags";
import { timingSafeEqualString } from "@/lib/timing-safe-equal";

// node:crypto is used below, so this must not run on the edge runtime.
export const runtime = "nodejs";

// A Directus flow calls this on every content change. If it stops working the
// site keeps serving stale content while the CMS shows the change as saved, so
// every branch below logs. `docker logs <container>` is the only place the
// operator can see which one was taken.
//
// Sanity used to sign the request body and next-sanity verified it. Directus
// does not sign, so the shared secret below is what authenticates the call.
// Directus sends a header instead, so the check is a constant time comparison
// of a shared secret. Staging and production must hold different secrets.
export async function POST(req: NextRequest) {
  const secret = process.env.CMS_REVALIDATE_SECRET;
  if (!secret) {
    console.error("[revalidate] CMS_REVALIDATE_SECRET is not set, refusing the request");
    return new NextResponse("Revalidation is not configured", { status: 500 });
  }

  const presented = req.headers.get("x-cms-revalidate-secret") ?? "";
  if (!timingSafeEqualString(presented, secret)) {
    console.error("[revalidate] rejected a request with a wrong secret");
    return new NextResponse("Invalid secret", { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as { collection?: string } | null;

  if (!body?.collection) {
    console.error("[revalidate] request body carried no collection");
    return new NextResponse("Bad request", { status: 400 });
  }

  const tags = tagsForCollection(body.collection);
  const paths = pathsForCollection(body.collection);

  if (tags.length === 0) {
    // 200 on purpose: retrying will not help, and a failing flow in the
    // Directus console would hide the real cause. The log is the signal.
    console.error(
      `[revalidate] no cache tag is mapped for collection "${body.collection}", nothing was revalidated`,
    );
    return NextResponse.json({ revalidated: false, collection: body.collection, tags: [] });
  }

  for (const tag of tags) {
    // { expire: 0 } is what this Next version's docs prescribe for a webhook
    // caller: the tag must be gone by the time this response is returned, not
    // merely marked stale for the next visitor. revalidateTag's second
    // argument is required here, not optional as in earlier Next versions.
    revalidateTag(tag, { expire: 0 });
  }

  for (const { path, type } of paths) {
    // Belt and braces alongside revalidateTag: revalidateTag expires the fetch
    // tag Next attached to the route's cache entry, while revalidatePath
    // expires the route directly through its soft path tag. The docs call
    // these complementary rather than redundant.
    revalidatePath(path, type);
  }

  console.log(
    `[revalidate] ${body.collection} invalidated ${tags.join(", ")}` +
      (paths.length > 0 ? ` and revalidated ${paths.map((p) => p.path).join(", ")}` : ""),
  );
  return NextResponse.json({
    revalidated: true,
    collection: body.collection,
    tags,
    paths: paths.map((p) => p.path),
  });
}
