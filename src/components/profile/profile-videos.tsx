import { ExternalLink } from "lucide-react";
import { isTallVideo, videoEmbedUrl } from "@/lib/video-embed";

// A project's videos, in its window on the profile. YouTube, Vimeo,
// Instagram and TikTok links play in the page; the last two are portrait and
// get a tall frame. Any other link is shown as a link, so a video on another
// site is still reachable.
// Portrait, and narrow enough that the whole video fits on a laptop screen.
// Instagram's frame adds its own name bar and footer, so it needs the room.
export const TALL_FRAME = "aspect-[9/16] w-full max-w-[340px] mx-auto";

export function VideoList({ urls }: { urls: string[] }) {
  if (urls.length === 0) return null;
  return (
    <div className={"grid gap-3" + (urls.length > 1 ? " md:grid-cols-2" : "")}>
      {urls.map((url, i) => {
        const embed = videoEmbedUrl(url);
        return embed ? (
          <div
            key={i}
            className={
              "relative rounded-lg overflow-hidden bg-black " +
              (isTallVideo(url) ? TALL_FRAME : "aspect-video")
            }
          >
            <iframe
              src={embed}
              title={`Video ${i + 1}`}
              className="absolute inset-0 w-full h-full"
              allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              loading="lazy"
            />
          </div>
        ) : (
          <a
            key={i}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-4 py-3 rounded-lg bg-white border border-kelele-gray-border text-sm font-medium text-kelele-pink hover:underline break-all"
          >
            <ExternalLink size={16} className="shrink-0" /> {url}
          </a>
        );
      })}
    </div>
  );
}
