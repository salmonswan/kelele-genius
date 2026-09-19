import Image from "next/image";
import { resolveAssetUrl } from "@/lib/assets";
import { collageSlots } from "@/lib/collage";
import { DEFAULT_COVER_GRADIENTS, gradientCss } from "@/lib/constants";
import type { PortfolioItem, PublicCreator } from "@/types/creator";
import { ProjectTile, VideoTile } from "./gallery-media";

interface Props {
  creator: PublicCreator;
}

type Entry =
  | { kind: "picture"; item: PortfolioItem }
  | { kind: "video"; url: string; index: number }
  | { kind: "project"; project: PublicCreator["projects"][number] };

// The profile's work as one collage, shaped like the directory card: the
// three hero pictures on top, then the gallery pictures, videos and projects.
export function PortfolioGallery({ creator }: Props) {
  const entries: Entry[] = [
    ...creator.portfolio.map((item) => ({ kind: "picture" as const, item })),
    ...creator.gallery.map((g) => ({
      kind: "picture" as const,
      item: { id: g.id, title: "", skill: "", url: "", coverImageUrl: g.imageUrl, videoUrl: null, coverColors: [] },
    })),
    ...creator.featuredVideoUrls.map((url, index) => ({ kind: "video" as const, url, index })),
    ...creator.projects.map((project) => ({ kind: "project" as const, project })),
  ];
  if (entries.length === 0) return null;
  const slots = collageSlots(entries.length);

  return (
    <div>
      <div className="flex items-center gap-2">
        <h2 className="font-heading font-bold text-[17px] text-kelele-dark">
          Gallery
        </h2>
        <span className="text-[13px] text-kelele-gray-mid">
          {entries.length} item
          {entries.length !== 1 ? "s" : ""}
        </span>
      </div>
      <div className="mt-3 grid grid-cols-6 gap-[2px] rounded-xl overflow-hidden">
        {entries.map((e, i) => {
          // Full width is wide and low; a pair is a little lower than the
          // hero row, as on the directory card; rows of three are 4:3.
          const { span } = slots[i];
          return (
            <div
              key={i}
              className={
                "relative " +
                (span === 6
                  ? "col-span-6 aspect-[5/2]"
                  : span === 3
                    ? "col-span-3 aspect-video"
                    : "col-span-2 aspect-[4/3]")
              }
            >
              {e.kind === "picture" ? (
                <Tile item={e.item} fallbackIdx={i} alt={e.item.title || `${creator.name}, work ${i + 1}`} />
              ) : e.kind === "video" ? (
                <VideoTile url={e.url} index={e.index} />
              ) : (
                <ProjectTile project={e.project} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Tile({
  item,
  fallbackIdx,
  alt,
}: {
  item: PortfolioItem;
  fallbackIdx: number;
  alt: string;
}) {
  const gradient =
    item.coverColors.length > 0
      ? gradientCss(item.coverColors)
      : gradientCss(
          DEFAULT_COVER_GRADIENTS[fallbackIdx % DEFAULT_COVER_GRADIENTS.length],
        );
  const resolved = resolveAssetUrl(item.coverImageUrl);

  const Body = (
    <div className="absolute inset-0 overflow-hidden" style={{ background: gradient }}>
      {resolved && (
        <Image
          src={resolved}
          alt={alt}
          fill
          sizes="(max-width:640px) 100vw, 1200px"
          className="object-cover"
          unoptimized
        />
      )}
    </div>
  );

  return item.url ? (
    <a
      href={item.url}
      target="_blank"
      rel="noopener noreferrer"
      className="block absolute inset-0 hover:opacity-90 transition-opacity"
    >
      {Body}
    </a>
  ) : (
    Body
  );
}
