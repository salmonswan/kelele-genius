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
function tiktok(link: string): { id: string; user: string | null } | null {
  const p = parse(link);
  if (!p || p.host !== "tiktok.com") return null;
  const m = p.u.pathname.match(/^\/(?:@([\w.-]+)\/video|v|embed(?:\/v2)?)\/(\d{8,})(?:\.html)?(?:\/|$)/);
  return m ? { id: m[2], user: m[1] ?? null } : null;
}

function tiktokId(link: string): string | null {
  return tiktok(link)?.id ?? null;
}

function vimeoId(link: string): string | null {
  const p = parse(link);
  if (!p || (p.host !== "vimeo.com" && p.host !== "player.vimeo.com")) return null;
  return p.u.pathname.match(/(?:^|\/)(\d{5,})(?:\/|$)/)?.[1] ?? null;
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
  const vm = vimeoId(link);
  return vm ? `https://player.vimeo.com/video/${vm}` : null;
}

// Instagram and TikTok videos are portrait, so they get a tall frame.
export function isTallVideo(link: string): boolean {
  return instagram(link) !== null || tiktokId(link) !== null;
}

// A still picture for a gallery tile. YouTube serves one at a fixed address.
// Vimeo, Instagram and TikTok only say where theirs is when asked, so the
// tile asks this site's own /api/video-thumbnail, which asks them.
export function videoThumbnailUrl(link: string): string | null {
  const yt = youtubeId(link);
  if (yt) return `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`;
  if (vimeoId(link) || instagram(link) || tiktok(link)) {
    return `/api/video-thumbnail?url=${encodeURIComponent(link)}`;
  }
  return null;
}

// Where /api/video-thumbnail asks for a link's picture, and for how long
// the answer may be kept. Only links the parsers above recognise get an
// address, rebuilt from the parsed id, so the route can never be made to
// fetch any other site. TikTok and Instagram pictures stop working after a
// while, so their answers are kept for 6 hours; Vimeo's for a day.
// Instagram needs a Meta app key ("app-id|app-secret"); without one, null.
export function thumbnailLookup(
  link: string,
  metaToken: string | undefined,
): { endpoint: string; seconds: number } | null {
  const q = encodeURIComponent;
  const vm = vimeoId(link);
  if (vm) {
    return {
      endpoint: `https://vimeo.com/api/oembed.json?url=${q(`https://vimeo.com/${vm}`)}&width=640`,
      seconds: 86400,
    };
  }
  const tt = tiktok(link);
  if (tt) {
    const clean = tt.user
      ? `https://www.tiktok.com/@${tt.user}/video/${tt.id}`
      : `https://www.tiktok.com/video/${tt.id}`;
    return { endpoint: `https://www.tiktok.com/oembed?url=${q(clean)}`, seconds: 21600 };
  }
  const ig = instagram(link);
  if (ig && metaToken) {
    const clean = `https://www.instagram.com/${ig.kind}/${ig.code}/`;
    return {
      endpoint: `https://graph.facebook.com/v21.0/instagram_oembed?url=${q(clean)}&fields=thumbnail_url&access_token=${q(metaToken)}`,
      seconds: 21600,
    };
  }
  return null;
}
