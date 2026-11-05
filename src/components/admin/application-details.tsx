"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { fetchCreatorApplication } from "@/lib/firestore/creators";
import { resolveAssetUrl } from "@/lib/assets";
import type { Creator } from "@/types/creator";
import type { CreatorApplication } from "@/types/creator-application";

type Load = { state: "loading" } | { state: "failed" } | { state: "ready"; app: CreatorApplication | null };

const Heading = ({ children }: { children: React.ReactNode }) => (
  <div className="text-[11px] font-semibold uppercase tracking-widest text-kelele-gray-mid">{children}</div>
);

// What the applicant uploaded, and the answers only reviewers see.
export function ApplicationDetails({ creator }: { creator: Creator }) {
  const [load, setLoad] = useState<Load>({ state: "loading" });

  useEffect(() => {
    let cancelled = false;
    fetchCreatorApplication(creator.id)
      .then((app) => !cancelled && setLoad({ state: "ready", app }))
      .catch((err) => {
        console.error("[admin] could not load application answers", err);
        if (cancelled) return;
        toast.error("Could not load this creator's application answers");
        setLoad({ state: "failed" });
      });
    return () => {
      cancelled = true;
    };
  }, [creator.id]);

  const app = load.state === "ready" ? load.app : null;
  const ai = new Set(app?.aiImageUrls ?? []);

  return (
    <div className="mt-5 flex flex-col gap-4">
      {creator.portfolio.length > 0 && (
        <div>
          <Heading>Hero images ({creator.portfolio.length})</Heading>
          <Thumbs urls={creator.portfolio.map((p) => p.coverImageUrl)} />
        </div>
      )}
      {creator.gallery.length > 0 && (
        <div>
          <Heading>Gallery ({creator.gallery.length})</Heading>
          <Thumbs urls={creator.gallery.map((g) => g.imageUrl)} ai={ai} />
        </div>
      )}
      {creator.featuredVideoUrls.length > 0 && (
        <div>
          <Heading>Videos</Heading>
          <Links urls={creator.featuredVideoUrls} />
        </div>
      )}
      {creator.projects.map((p) => (
        <div key={p.id}>
          <Heading>Project: {p.title}</Heading>
          {p.description && <p className="text-[13px] text-kelele-gray-mid whitespace-pre-line">{p.description}</p>}
          <Links urls={p.videoUrls} />
          <Thumbs urls={p.imageUrls} />
        </div>
      ))}

      <div className="p-3 rounded-lg bg-white border border-kelele-gray-border flex flex-col gap-2 text-[13px]">
        <Heading>Not public, for application purposes</Heading>
        {load.state === "loading" && <span className="text-kelele-gray-mid">Loading...</span>}
        {load.state === "failed" && (
          <span className="text-kelele-red font-semibold">These answers could not load.</span>
        )}
        {load.state === "ready" && !app && (
          <span className="text-kelele-gray-mid">No answers. This application was sent before these questions existed.</span>
        )}
        {app && (
          <>
            <Answer label="References" value={app.references} />
            <Answer label="Comments" value={app.comments} />
            <Answer label="Certificates" value={app.certificates} />
            <Answer label="How they heard about the platform" value={app.heardAbout} />
            <Answer
              label="Terms accepted"
              value={
                app.termsAcceptedAt
                  ? new Date(app.termsAcceptedAt).toLocaleString("en-GB", {
                      timeZone: "Africa/Kampala",
                      dateStyle: "medium",
                      timeStyle: "short",
                    }) + " (Kampala time)"
                  : "No"
              }
            />
          </>
        )}
      </div>
    </div>
  );
}

function Answer({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="font-semibold text-kelele-gray-mid">{label}</div>
      <div className="whitespace-pre-line text-kelele-dark">{value || "Not given"}</div>
    </div>
  );
}

function Links({ urls }: { urls: string[] }) {
  return (
    <div className="mt-1 flex flex-col gap-0.5">
      {urls.map((u, i) => (
        <a key={i} href={u} target="_blank" rel="noopener noreferrer" className="text-[13px] text-kelele-pink hover:underline break-all">
          {u}
        </a>
      ))}
    </div>
  );
}

function Thumbs({ urls, ai }: { urls: string[]; ai?: Set<string> }) {
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {urls.map((u, i) => (
        <Thumb key={`${u}-${i}`} url={u} ai={ai?.has(u) ?? false} />
      ))}
    </div>
  );
}

function Thumb({ url, ai }: { url: string; ai: boolean }) {
  const [broken, setBroken] = useState(false);
  const src = resolveAssetUrl(url);
  return (
    <a href={src || url} target="_blank" rel="noopener noreferrer" className="relative w-24 h-16 rounded-md overflow-hidden bg-kelele-gray-light border border-kelele-gray-border">
      {src && !broken && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="w-full h-full object-cover" onError={() => setBroken(true)} />
      )}
      {ai && (
        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] font-semibold">
          Made with AI
        </span>
      )}
    </a>
  );
}
