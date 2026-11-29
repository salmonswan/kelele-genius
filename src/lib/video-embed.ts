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

// An Instagram post, reel or TV link, as its kind and short code. A link
// copied from a profile can carry the account name first.
function instagram(link: string): { kind: string; code: string } | null {
  const p = parse(link);
  if (!p || (p.host !== "instagram.com" && p.host !== "instagr.am")) return null;
  const m = p.u.pathname.match(/^\/(?:[\w.]+\/)?(p|reels?|tv)\/([\w-]+)/);
  if (!m || !ID.test(m[2])) return null;
  return { kind: m[1] === "reels" ? "reel" : m[1], code: m[2] };
}

// The number of a TikTok video. Short share links (vm.tiktok.com) hide it,
// and only TikTok's server can turn one into a number, so those stay links.
function tiktokId(link: string): string | null {
  const p = parse(link);
  if (!p || p.host !== "tiktok.com") return null;
  const m = p.u.pathname.match(/^\/(?:@[\w.-]+\/video|v|embed(?:\/v2)?)\/(\d{8,})(?:\.html)?(?:\/|$)/);
  return m ? m[1] : null;
}

// The address to play a video inside the page, for YouTube, Vimeo,
// Instagram and TikTok links. Anything else returns null and is shown as a
// plain link instead.
export function videoEmbedUrl(link: string): string | null {
  const yt = youtubeId(link);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt}`;
  const ig = instagram(link);
  if (ig) return `https://www.instagram.com/${ig.kind}/${ig.code}/embed`;
  const tt = tiktokId(link);
  if (tt) return `https://www.tiktok.com/player/v1/${tt}`;
  const p = parse(link);
  if (p && (p.host === "vimeo.com" || p.host === "player.vimeo.com")) {
    const v = p.u.pathname.match(/(?:^|\/)(\d{5,})(?:\/|$)/)?.[1];
    return v ? `https://player.vimeo.com/video/${v}` : null;
  }
  return null;
}

// Instagram and TikTok videos are portrait, so they get a tall frame.
export function isTallVideo(link: string): boolean {
  return instagram(link) !== null || tiktokId(link) !== null;
}

// A still picture for a gallery tile. YouTube serves one at a fixed address;
// Vimeo, Instagram and TikTok need a call to their APIs, so they get none and the
// tile shows a plain dark background instead.
export function videoThumbnailUrl(link: string): string | null {
  const yt = youtubeId(link);
  return yt ? `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` : null;
}
