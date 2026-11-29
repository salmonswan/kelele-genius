import { NextResponse, type NextRequest } from "next/server";
import { thumbnailLookup } from "@/lib/video-embed";

export const runtime = "nodejs";

// The still picture for a Vimeo, Instagram or TikTok video tile. Those
// sites only say where a video's picture is when asked, so this asks them
// and sends the browser on to the picture. The lookup is cached for as long
// as thumbnailLookup says, so a busy profile does not ask again each view.
//
// Only links the video parsers recognise are looked up, at an address
// rebuilt from the parsed id, so this cannot be used to fetch other sites.
// Any failure answers 404: the tile's picture then fails to load and it
// shows its plain dark background, exactly as before thumbnails existed.

function none(reason: string, seconds = 3600) {
  return new NextResponse(null, {
    status: 404,
    headers: { "Cache-Control": `public, max-age=${seconds}`, "X-Thumbnail": reason },
  });
}

export async function GET(req: NextRequest) {
  const link = req.nextUrl.searchParams.get("url") ?? "";
  const lookup = thumbnailLookup(link, process.env.META_OEMBED_TOKEN);
  if (!lookup) return none("not-supported");

  // The endpoint can carry the Meta key, so only its host is ever logged.
  const host = new URL(lookup.endpoint).host;
  let res: Response;
  try {
    res = await fetch(lookup.endpoint, {
      next: { revalidate: lookup.seconds },
      signal: AbortSignal.timeout(5000),
    });
  } catch (err) {
    console.error(`[video-thumbnail] ${host} did not answer`, err instanceof Error ? err.message : err);
    return none("unreachable", 300);
  }
  if (!res.ok) {
    const body = (await res.text().catch(() => "")).slice(0, 300);
    console.error(`[video-thumbnail] ${host} answered ${res.status}: ${body}`);
    return none(`upstream-${res.status}`, 600);
  }
  const data = (await res.json().catch(() => null)) as { thumbnail_url?: unknown } | null;
  const pic = typeof data?.thumbnail_url === "string" ? data.thumbnail_url : "";
  if (!pic.startsWith("https://")) {
    console.error(`[video-thumbnail] ${host} gave no usable picture`);
    return none("no-picture", 600);
  }
  // Kept by the browser for an hour at most: TikTok and Instagram picture
  // addresses expire, and this route hands out a fresh one when asked.
  return NextResponse.redirect(pic, {
    status: 302,
    headers: { "Cache-Control": "public, max-age=3600" },
  });
}
