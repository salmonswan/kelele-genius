"use client";

import { useMemo } from "react";
import { useCreators } from "@/hooks/use-creators";
import { DEFAULT_COVER_GRADIENTS, gradientCss } from "@/lib/constants";
import { resolveAssetUrl } from "@/lib/assets";
import type { Creator } from "@/types/creator";

interface Card {
  creatorId: string;
  covers: { imageUrl: string; gradient: string }[];
}

function shuffleSeed<T>(list: T[], seed: number): T[] {
  const copy = [...list];
  let s = seed;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const j = s % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildCard(c: Creator): Card {
  const covers: { imageUrl: string; gradient: string }[] = [];
  for (let i = 0; i < 3; i++) {
    const p = c.portfolio[i];
    if (p) {
      covers.push({
        imageUrl: resolveAssetUrl(p.coverImageUrl),
        gradient:
          p.coverColors.length > 0
            ? gradientCss(p.coverColors)
            : gradientCss(DEFAULT_COVER_GRADIENTS[i % 3]),
      });
    } else {
      covers.push({
        imageUrl: "",
        gradient: gradientCss(DEFAULT_COVER_GRADIENTS[i % 3]),
      });
    }
  }
  return { creatorId: c.id, covers };
}

const FALLBACK_GRADIENTS = [
  ["#667eea", "#764ba2"],
  ["#f093fb", "#f5576c"],
  ["#4facfe", "#00f2fe"],
  ["#fa709a", "#fee140"],
  ["#30cfd0", "#330867"],
  ["#a8edea", "#fed6e3"],
  ["#ff9a9e", "#fecfef"],
  ["#ffecd2", "#fcb69f"],
];

function buildFallbackCard(i: number): Card {
  const gA = gradientCss(FALLBACK_GRADIENTS[i % FALLBACK_GRADIENTS.length]);
  const gB = gradientCss(FALLBACK_GRADIENTS[(i + 1) % FALLBACK_GRADIENTS.length]);
  const gC = gradientCss(FALLBACK_GRADIENTS[(i + 2) % FALLBACK_GRADIENTS.length]);
  return {
    creatorId: `fallback-${i}`,
    covers: [
      { imageUrl: "", gradient: gA },
      { imageUrl: "", gradient: gB },
      { imageUrl: "", gradient: gC },
    ],
  };
}

export function BackgroundCards() {
  const { creators } = useCreators();

  const columns = useMemo(() => {
    const COLS = 6;
    const MIN_PER_COL = 4;

    let cards: Card[] =
      creators.length > 0
        ? shuffleSeed(creators, 42).map(buildCard)
        : Array.from({ length: 24 }, (_, i) => buildFallbackCard(i));

    // Distribute across columns
    const cols: Card[][] = Array.from({ length: COLS }, () => []);
    cards.forEach((c, i) => cols[i % COLS].push(c));

    // Repeat each column so it's long enough for seamless scroll
    return cols.map((col) => {
      const padded = [...col];
      while (padded.length < MIN_PER_COL) padded.push(...col);
      return padded;
    });
  }, [creators]);

  return (
    <div className="absolute inset-0 flex overflow-hidden">
      {columns.map((cards, colIdx) => (
        <div
          key={colIdx}
          className="flex-1 min-w-0"
          style={{
            animation: `kelele-scroll-${colIdx % 2 === 0 ? "up" : "down"} 90s linear infinite`,
            animationDelay: `-${colIdx * 10}s`,
          }}
        >
          {[...cards, ...cards].map((card, i) => (
            <CardTile key={`${card.creatorId}-${colIdx}-${i}`} card={card} />
          ))}
        </div>
      ))}
      <style jsx>{`
        @keyframes kelele-scroll-up {
          from { transform: translateY(0); }
          to { transform: translateY(-50%); }
        }
        @keyframes kelele-scroll-down {
          from { transform: translateY(-50%); }
          to { transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}

function CoverTile({ cover }: { cover: { imageUrl: string; gradient: string } }) {
  return (
    <div
      className="relative w-full h-full"
      style={{ background: cover.gradient }}
    >
      {cover.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={cover.imageUrl}
          alt=""
          className="w-full h-full object-cover"
          loading="lazy"
        />
      )}
    </div>
  );
}

function CardTile({ card }: { card: Card }) {
  return (
    <div className="h-[280px] m-1 rounded-xl overflow-hidden shadow-sm bg-white">
      <div className="h-full flex flex-col gap-0.5">
        <div className="flex-[3] overflow-hidden">
          <CoverTile cover={card.covers[0]} />
        </div>
        <div className="flex-[2] flex gap-0.5">
          <div className="flex-1 overflow-hidden">
            <CoverTile cover={card.covers[1]} />
          </div>
          <div className="flex-1 overflow-hidden">
            <CoverTile cover={card.covers[2]} />
          </div>
        </div>
      </div>
    </div>
  );
}
