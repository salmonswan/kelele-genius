"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { resolveAssetUrl } from "@/lib/assets";
import {
  DEFAULT_COVER_GRADIENTS,
  gradientCss,
} from "@/lib/constants";
import type { PortfolioItem } from "@/types/creator";

interface Props {
  portfolio: PortfolioItem[];
  height: number;
}

export function CoverSlideshow({ portfolio, height }: Props) {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (portfolio.length <= 1) return;
    const t = setInterval(() => {
      setIdx((i) => (i + 1) % portfolio.length);
    }, 4000);
    return () => clearInterval(t);
  }, [portfolio.length]);

  if (portfolio.length === 0) {
    return (
      <div
        className="w-full"
        style={{
          height,
          background: "linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)",
        }}
      />
    );
  }

  return (
    <div
      className="relative w-full overflow-hidden"
      style={{ height }}
      aria-hidden
    >
      {portfolio.map((item, i) => {
        const gradient =
          item.coverColors.length > 0
            ? gradientCss(item.coverColors)
            : gradientCss(
                DEFAULT_COVER_GRADIENTS[i % DEFAULT_COVER_GRADIENTS.length],
              );
        const resolved = resolveAssetUrl(item.coverImageUrl);
        return (
          <div
            key={item.id}
            className="absolute inset-0 transition-opacity duration-700 ease-in-out"
            style={{
              background: gradient,
              opacity: i === idx ? 1 : 0,
            }}
          >
            {resolved && (
              <Image
                src={resolved}
                alt=""
                fill
                sizes="100vw"
                className="object-cover"
                priority={i === 0}
                unoptimized
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
