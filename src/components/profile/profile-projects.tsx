"use client";

import { useState } from "react";
import type { CreatorProject } from "@/types/creator";
import { resolveAssetUrl } from "@/lib/assets";
import { VideoList } from "./profile-videos";

export function ProfileProjects({ projects }: { projects: CreatorProject[] }) {
  if (projects.length === 0) return null;
  return (
    <div className="flex flex-col gap-6">
      {projects.map((p) => (
        <section key={p.id}>
          <h2 className="font-heading font-bold text-[17px] text-kelele-dark">{p.title}</h2>
          <div className="mt-3 flex flex-col gap-3">
            <VideoList urls={p.videoUrls} />
            {p.imageUrls.length > 0 && (
              <div className="rounded-xl bg-kelele-gray-light p-1.5 grid gap-1.5 grid-cols-3">
                {p.imageUrls.map((url, i) => (
                  <ProjectImage key={url} url={url} alt={`${p.title}, image ${i + 1}`} />
                ))}
              </div>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}

function ProjectImage({ url, alt }: { url: string; alt: string }) {
  const [broken, setBroken] = useState(false);
  const src = resolveAssetUrl(url);
  if (!src || broken) return null;
  return (
    <div className="relative aspect-[4/3] rounded-lg overflow-hidden bg-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="w-full h-full object-cover" loading="lazy" onError={() => setBroken(true)} />
    </div>
  );
}
