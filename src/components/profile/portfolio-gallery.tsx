"use client";

import { useState } from "react";
import { resolveAssetUrl } from "@/lib/assets";
import type { PublicCreator } from "@/types/creator";
import { CollageGrid, useShapes, VIDEO_SHAPE } from "./collage-grid";
import { ProjectTile, VideoTile } from "./gallery-media";

interface Props {
  creator: PublicCreator;
}

type Entry =
  | { kind: "video"; url: string; index: number }
  | { kind: "picture"; url: string | null }
  | { kind: "project"; project: PublicCreator["projects"][number] };

// The profile's work as one collage: videos first, then the gallery
// pictures, then the projects. The hero pictures come first among the
// pictures: they also run as the slideshow at the top of the profile, and
// the gallery is the place to see them whole. Every picture keeps its own
// shape (see src/lib/collage.ts).
export function PortfolioGallery({ creator }: Props) {
  const entries: Entry[] = [
    ...creator.featuredVideoUrls.map((url, index) => ({ kind: "video" as const, url, index })),
    ...creator.portfolio
      .filter((p) => p.coverImageUrl)
      .map((p) => ({ kind: "picture" as const, url: resolveAssetUrl(p.coverImageUrl) || null })),
    ...creator.gallery.map((g) => ({ kind: "picture" as const, url: resolveAssetUrl(g.imageUrl) || null })),
    ...creator.projects.map((project) => ({ kind: "project" as const, project })),
  ];
  const measured = useShapes(entries.map((e) => (e.kind === "picture" ? e.url : null)));
  if (entries.length === 0) return null;
  const shapes = measured && entries.map((e, i) => (e.kind === "picture" ? measured[i] : VIDEO_SHAPE));

  return (
    <div>
      <div className="flex items-center gap-2">
        <h2 className="font-heading font-bold text-[17px] text-kelele-dark">Gallery</h2>
        <span className="text-[13px] text-kelele-gray-mid">
          {entries.length} item{entries.length !== 1 ? "s" : ""}
        </span>
      </div>
      <div className="mt-3">
        <CollageGrid
          shapes={shapes}
          seed={creator.id}
          render={(i) => {
            const e = entries[i];
            if (e.kind === "video") return <VideoTile url={e.url} index={e.index} />;
            if (e.kind === "project") return <ProjectTile project={e.project} />;
            return <Picture url={e.url} alt={`${creator.name}, work ${i + 1}`} />;
          }}
        />
      </div>
    </div>
  );
}

function Picture({ url, alt }: { url: string | null; alt: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="absolute inset-0 overflow-hidden bg-kelele-dark">
      {url && !broken && (
        // eslint-disable-next-line @next/next/no-img-element -- a remote picture with its own error fallback
        <img src={url} alt={alt} className="w-full h-full object-cover" onError={() => setBroken(true)} />
      )}
    </div>
  );
}
