export const COLS = 6;
export const MIN_PER_COL = 4;

/**
 * Deals cards round robin into COLS columns, then repeats cards until every
 * column is long enough for the seamless scroll the login background needs.
 *
 * Padding draws from the whole list rather than from the column itself. A
 * column holds nothing at all when there are fewer cards than columns, and
 * repeating an empty column adds nothing, so the old version spun for ever on
 * any count from 1 to 5 and froze the tab. Drawing from the whole list also
 * keeps the background full: guarding the empty case alone would leave a
 * blank stripe down a page built around these cards.
 */
export function buildColumns<T>(cards: readonly T[]): T[][] {
  const cols: T[][] = Array.from({ length: COLS }, () => []);
  if (cards.length === 0) return cols;

  cards.forEach((c, i) => cols[i % COLS].push(c));

  return cols.map((col, colIdx) => {
    const padded = [...col];
    // Start each column at a different point in the list so short columns do
    // not all pad with the same card in the same order.
    let next = colIdx;
    while (padded.length < MIN_PER_COL) {
      padded.push(cards[next % cards.length]);
      next++;
    }
    return padded;
  });
}
