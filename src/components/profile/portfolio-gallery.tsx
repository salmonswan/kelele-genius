import Image from "next/image";
import { resolveAssetUrl } from "@/lib/assets";
import {
  DEFAULT_COVER_GRADIENTS,
  gradientCss,
} from "@/lib/constants";
import type { PublicCreator, PortfolioItem } from "@/types/creator";

interface Props {
  creator: PublicCreator;
}

export function PortfolioGallery({ creator }: Props) {
  // The hero images come first, then the rest of the gallery.
  const items: PortfolioItem[] = [
    ...creator.portfolio,
    ...creator.gallery.map((g) => ({
      id: g.id,
      title: "",
      skill: "",
      url: "",
      coverImageUrl: g.imageUrl,
      videoUrl: null,
      coverColors: [],
    })),
  ];
  if (items.length === 0) return null;

  return (
    <div>
      <div className="flex items-center gap-2">
        <h2 className="font-heading font-bold text-[17px] text-kelele-dark">
          Gallery
        </h2>
        <span className="text-[13px] text-kelele-gray-mid">
          {items.length} item
          {items.length !== 1 ? "s" : ""}
        </span>
      </div>
      <div className="mt-3 rounded-xl bg-kelele-gray-light p-1.5">
        <div className="grid gap-1.5 grid-cols-3">
          {items.map((item, i) => (
            <Tile key={`${item.id}-${i}`} item={item} fallbackIdx={i} alt={item.title || `${creator.name}, work ${i + 1}`} />
          ))}
        </div>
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
    <div
      className="relative aspect-[4/3] rounded-lg overflow-hidden"
      style={{ background: gradient }}
    >
      {resolved && (
        <Image
          src={resolved}
          alt={alt}
          fill
          sizes="(max-width:640px) 50vw, 250px"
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
      className="block hover:opacity-90 transition-opacity"
    >
      {Body}
    </a>
  ) : (
    Body
  );
}
