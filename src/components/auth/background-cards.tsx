"use client";

import { useMemo } from "react";

const GRADIENTS = [
  "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
  "linear-gradient(135deg, #f093fb 0%, #f5576c 100%)",
  "linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)",
  "linear-gradient(135deg, #fa709a 0%, #fee140 100%)",
  "linear-gradient(135deg, #30cfd0 0%, #330867 100%)",
  "linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)",
  "linear-gradient(135deg, #ff9a9e 0%, #fecfef 100%)",
  "linear-gradient(135deg, #ffecd2 0%, #fcb69f 100%)",
];

interface Card {
  a: string;
  b: string;
  c: string;
}

function buildCards(count: number): Card[] {
  const cards: Card[] = [];
  for (let i = 0; i < count; i++) {
    cards.push({
      a: GRADIENTS[i % GRADIENTS.length],
      b: GRADIENTS[(i + 1) % GRADIENTS.length],
      c: GRADIENTS[(i + 2) % GRADIENTS.length],
    });
  }
  return cards;
}

export function BackgroundCards() {
  const columns = useMemo(() => {
    const cols = 6;
    const perCol = 8;
    return Array.from({ length: cols }, (_, i) =>
      buildCards(perCol).map((c, j) => ({
        ...c,
        key: `${i}-${j}`,
      })),
    );
  }, []);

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
            <CardTile key={`${card.key}-${i}`} card={card} />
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

function CardTile({ card }: { card: Card }) {
  return (
    <div className="h-[280px] m-1 rounded-xl overflow-hidden shadow-sm bg-white">
      <div className="h-full flex flex-col gap-0.5">
        <div className="flex-[3]" style={{ background: card.a }} />
        <div className="flex-[2] flex gap-0.5">
          <div className="flex-1" style={{ background: card.b }} />
          <div className="flex-1" style={{ background: card.c }} />
        </div>
      </div>
    </div>
  );
}
