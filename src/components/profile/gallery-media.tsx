"use client";

import { useState } from "react";
import { ExternalLink, Play } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { resolveAssetUrl } from "@/lib/assets";
import { isTallVideo, videoEmbedUrl, videoThumbnailUrl } from "@/lib/video-embed";
import type { CreatorProject } from "@/types/creator";
import { CollageGrid, useShapes } from "./collage-grid";
import { TALL_FRAME, VideoList } from "./profile-videos";

const tileClass =
  "group relative block w-full h-full overflow-hidden bg-kelele-dark text-left focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-kelele-pink";

// A still picture that simply disappears if it cannot load, leaving the dark
// tile behind it.
function Still({ src, alt }: { src: string | null; alt: string }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a remote thumbnail with its own error fallback
    <img
      src={src}
      alt={alt}
      className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      onError={() => setBroken(true)}
    />
  );
}

function PlayMark() {
  return (
    <span className="absolute inset-0 flex items-center justify-center">
      <span className="w-14 h-14 rounded-full bg-white/90 text-kelele-dark flex items-center justify-center shadow-lg">
        <Play size={24} className="ml-1" fill="currentColor" />
      </span>
    </span>
  );
}

const dialogClass =
  "w-[960px] max-w-[calc(100%-2rem)] sm:max-w-[960px] max-h-[calc(100dvh-2rem)] overflow-y-auto gap-0 p-0 rounded-2xl border-0";

// A video in the collage. YouTube, Vimeo, Instagram and TikTok play in a
// window on the page (the last two in a narrow, tall one);
// a link to anywhere else opens that site in a new tab.
export function VideoTile({ url, index }: { url: string; index: number }) {
  const [open, setOpen] = useState(false);
  const embed = videoEmbedUrl(url);
  const tall = isTallVideo(url);
  const label = `Video ${index + 1}`;
  const face = (
    <>
      <Still src={videoThumbnailUrl(url)} alt="" />
      <PlayMark />
    </>
  );
  if (!embed) {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className={tileClass} aria-label={`${label}, opens in a new tab`}>
        {face}
        <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/60 text-[11px] text-white">
          <ExternalLink size={11} /> Watch
        </span>
      </a>
    );
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={tileClass} aria-label={`Play ${label.toLowerCase()}`}>
        {face}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={tall ? `${dialogClass} sm:max-w-[420px]` : dialogClass}>
          {/* A white title row keeps the close button visible; over the
              black player it would be dark on dark. */}
          <div className="px-6 pt-5 pb-4">
            <DialogTitle className="font-heading font-bold text-lg text-kelele-dark">{label}</DialogTitle>
          </div>
          <div className={tall ? `relative bg-black ${TALL_FRAME} max-w-none` : "relative aspect-video bg-black"}>
            {open && (
              <iframe
                src={`${embed}${embed.includes("?") ? "&" : "?"}autoplay=1`}
                title={label}
                className="absolute inset-0 w-full h-full"
                allow="autoplay; accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

// A project in the collage: its first picture (or its first video's still)
// with the title over it. Opens the whole project in a window.
export function ProjectTile({ project }: { project: CreatorProject }) {
  const [open, setOpen] = useState(false);
  const cover =
    resolveAssetUrl(project.imageUrls[0]) ||
    project.videoUrls.map(videoThumbnailUrl).find(Boolean) ||
    null;
  const counts = [
    project.videoUrls.length ? `${project.videoUrls.length} video${project.videoUrls.length > 1 ? "s" : ""}` : "",
    project.imageUrls.length ? `${project.imageUrls.length} picture${project.imageUrls.length > 1 ? "s" : ""}` : "",
  ].filter(Boolean).join(" · ");
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={tileClass} aria-label={`Open project ${project.title}`}>
        <Still src={cover} alt="" />
        <span className="absolute inset-x-0 bottom-0 px-3 pt-8 pb-2.5 bg-gradient-to-t from-black/75 to-transparent">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-white/75">Project</span>
          <span className="block font-heading font-bold text-[15px] leading-tight text-white">{project.title}</span>
          {counts && <span className="block mt-0.5 text-[11px] text-white/75">{counts}</span>}
        </span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={dialogClass}>
          <div className="px-6 pt-5 pb-4">
            <DialogTitle className="font-heading font-bold text-lg text-kelele-dark">{project.title}</DialogTitle>
          </div>
          <div className="px-6 pb-6 flex flex-col gap-3">
            {project.description && (
              <p className="text-sm leading-[1.6] text-kelele-gray-mid whitespace-pre-line">{project.description}</p>
            )}
            {open && <VideoList urls={project.videoUrls} />}
            {open && project.imageUrls.length > 0 && <ProjectPictures project={project} />}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

// Measured only once the window opens, so a closed project costs nothing.
function ProjectPictures({ project }: { project: CreatorProject }) {
  const urls = project.imageUrls.map((u) => resolveAssetUrl(u) || null);
  const shapes = useShapes(urls);
  return (
    <CollageGrid
      shapes={shapes}
      seed={`${project.id}:${project.title}`}
      render={(i) => (
        <div className="absolute inset-0 bg-kelele-gray-light">
          <Still src={urls[i]} alt={`${project.title}, picture ${i + 1}`} />
        </div>
      )}
    />
  );
}
