import { ExternalLink } from "lucide-react";
import { videoEmbedUrl } from "@/lib/video-embed";

// A project's videos, in its window on the profile. YouTube and Vimeo links
// play in the page. Any other link is shown as a link, so a video on another
// site is still reachable.
export function VideoList({ urls }: { urls: string[] }) {
  if (urls.length === 0) return null;
  return (
    <div className={"grid gap-3" + (urls.length > 1 ? " md:grid-cols-2" : "")}>
      {urls.map((url, i) => {
        const embed = videoEmbedUrl(url);
        return embed ? (
          <div key={i} className="relative aspect-video rounded-lg overflow-hidden bg-black">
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
