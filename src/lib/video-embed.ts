function parse(link: string): { host: string; u: URL } | null {
  try {
    const u = new URL(link.trim());
    return { host: u.hostname.replace(/^www\.|^m\./, ""), u };
  } catch {
    return null;
  }
}

const ID = /^[\w-]{6,}$/;

// The video id of a YouTube link, or null for anything else.
function youtubeId(link: string): string | null {
  const p = parse(link);
  if (!p) return null;
  const { host, u } = p;
  let v = "";
  if (host === "youtu.be") v = u.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com")
    v =
      u.searchParams.get("v") ??
      u.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1] ??
      "";
  return ID.test(v) ? v : null;
}

// The address to play a video inside the page, for YouTube and Vimeo links.
// Anything else returns null and is shown as a plain link instead.
export function videoEmbedUrl(link: string): string | null {
  const yt = youtubeId(link);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt}`;
  const p = parse(link);
  if (p && (p.host === "vimeo.com" || p.host === "player.vimeo.com")) {
    const v = p.u.pathname.match(/(?:^|\/)(\d{5,})(?:\/|$)/)?.[1];
    return v ? `https://player.vimeo.com/video/${v}` : null;
  }
  return null;
}

// A still picture for a gallery tile. YouTube serves one at a fixed address;
// Vimeo needs a call to its API, so Vimeo and other links get none and the
// tile shows a plain dark background instead.
export function videoThumbnailUrl(link: string): string | null {
  const yt = youtubeId(link);
  return yt ? `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` : null;
}
