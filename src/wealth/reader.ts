// The Currency tab, read from one picture of the game.

import { parseCounter, type Count } from "./count";
import { isEmptyCell } from "./empty";
import { REFERENCE_HEIGHT, type Screen } from "./screen";
import { READABLE_HEIGHTS, readCounts } from "./stack-counts";
import { findCells } from "./stash-cells";

export interface ReadSlot { slot: string; name: string; count: Count }

/** From the cell's corner: past its frame. */
const INSIDE = 8;

export function readCurrency(screen: Screen): ReadSlot[] {
  const { width, height, data } = screen;
  if (!READABLE_HEIGHTS.includes(height) || width < height * 1.5 || data.length !== width * height * 4)
    throw new Error("Unsupported game dimensions: use 1080p or 1440p, at the default UI scale.");
  const cells = findCells(screen);
  if (!cells) throw new Error("Currency tab layout not found. Open the tab in the game, with nothing over it.");
  const inside = Math.round((INSIDE * height) / REFERENCE_HEIGHT);
  const counts = readCounts(screen, cells.map(({ x, y }) => ({ x: x + inside, y: y + inside })));
  return cells.flatMap(({ slot, name, x, y, isSeen }, place) => {
    if (!name) return [];
    const empty = isSeen && isEmptyCell(screen, slot, x, y);
    const count: Count = !isSeen ? { kind: "unknown" } : empty ? { kind: "exact", value: 0 } : parseCounter(counts[place] ?? null);
    return [{ slot, name, count }];
  });
}
