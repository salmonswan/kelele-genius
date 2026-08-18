import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { parseBody } from "next-sanity/webhook";
import { tagsForType } from "@/sanity/lib/tags";

// Sanity calls this on every publish. If it stops working the site keeps
// serving stale content while the studio shows the change as published, so
// every branch below logs. `docker logs <container>` is the only place the
// operator can see which one was taken.
export async function POST(req: NextRequest) {
  const secret = process.env.SANITY_REVALIDATE_SECRET;
  if (!secret) {
    console.error("[revalidate] SANITY_REVALIDATE_SECRET is not set, refusing the webhook");
    return new NextResponse("Revalidation is not configured", { status: 500 });
  }

  const { body, isValidSignature } = await parseBody<{ _type?: string }>(req, secret);

  if (!isValidSignature) {
    console.error("[revalidate] rejected a request with an invalid signature");
    return new NextResponse("Invalid signature", { status: 401 });
  }

  if (!body?._type) {
    console.error("[revalidate] webhook body carried no _type");
    return new NextResponse("Bad request", { status: 400 });
  }

  const tags = tagsForType(body._type);

  if (tags.length === 0) {
    // 200 on purpose: retrying will not help, and a failing webhook in the
    // Sanity console would hide the real cause. The log is the signal.
    console.error(
      `[revalidate] no cache tag is mapped for document type "${body._type}", nothing was revalidated`,
    );
    return NextResponse.json({ revalidated: false, type: body._type, tags: [] });
  }

  for (const tag of tags) {
    // { expire: 0 } is what this Next version's docs prescribe for a webhook
    // caller: the tag must be gone by the time this response is returned, not
    // merely marked stale for the next visitor under stale-while-revalidate
    // (the "max" profile). revalidateTag's second argument is required here,
    // not optional as in earlier Next versions.
    revalidateTag(tag, { expire: 0 });
  }

  console.log(`[revalidate] ${body._type} invalidated ${tags.join(", ")}`);
  return NextResponse.json({ revalidated: true, type: body._type, tags });
}
