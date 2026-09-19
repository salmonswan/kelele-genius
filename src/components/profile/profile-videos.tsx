import { ExternalLink } from "lucide-react";
import { videoEmbedUrl } from "@/lib/video-embed";

// YouTube and Vimeo links play in the page. Any other link is shown as a
// link, so a video on another site is still reachable.
export function VideoList({ urls }: { urls: string[] }) {
  if (urls.length === 0) return null;
  return (
    <div className="grid gap-3 md:grid-cols-2">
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

export function ProfileVideos({ urls }: { urls: string[] }) {
  if (urls.length === 0) return null;
  return (
    <div>
      <h2 className="font-heading font-bold text-[17px] text-kelele-dark">Videos</h2>
      <div className="mt-3">
        <VideoList urls={urls} />
      </div>
    </div>
  );
}
