// Where the cells of the Currency tab are on the screen. The tab is always laid out the same way: what has to be
// found is how far it is from its usual place, and whether it is there at all.

import layout from "./currency-layout.json";
import frames from "./frames.json";
import { fromBase64, likeness, REFERENCE_HEIGHT, type Screen } from "./screen";

export interface Cell {
  /** Its place in the layout. */
  slot: string;
  /** What it holds. None: anything the player puts there. */
  name?: string;
  x: number;
  y: number;
  isSeen: boolean;
}

const NAMES: Record<string, string> = layout.slots;
const [LEFT, TOP] = layout.origin as [number, number];
const CELLS = layout.signature as [number, number][];

/** Of a cell's picture only its frame is always the same: not the item inside, nor the count in its corner. */
const FRAME = (() => {
  const { width, height, data } = frames[0]!;
  const pixels = fromBase64(data);
  const BORDER = 12, STEP = 2;
  const isCount = (x: number, y: number) => x < 64 && y < 30;
  const points: { x: number; y: number }[] = [];
  const values: number[] = [];
  for (let y = 0; y < height; y += STEP) for (let x = 0; x < width; x += STEP) {
    const isInside = Math.min(x, y, width - 1 - x, height - 1 - y) >= BORDER;
    if (isInside || isCount(x, y)) continue;
    points.push({ x, y });
    values.push(pixels[y * width + x]!);
  }
  return { points, values };
})();

function frameAt({ width, height, data }: Screen, left: number, top: number, scale: number): number {
  const seen = new Float64Array(FRAME.points.length);
  for (const [place, point] of FRAME.points.entries()) {
    const x = left + Math.round(point.x * scale), y = top + Math.round(point.y * scale);
    if (x < 0 || y < 0 || x >= width || y >= height) return 0;
    const at = 4 * (y * width + x);
    seen[place] = 0.114 * data[at]! + 0.587 * data[at + 1]! + 0.299 * data[at + 2]!;
  }
  return likeness(seen, FRAME.values);
}

/** The place around (x, y) where `score` is highest. */
function best(x: number, y: number, reach: number, step: number, score: (x: number, y: number) => number) {
  let found = { x, y, score: -Infinity };
  for (let dy = -reach; dy <= reach; dy += step) for (let dx = -reach; dx <= reach; dx += step) {
    const now = score(x + dx, y + dy);
    if (now > found.score) found = { x: x + dx, y: y + dy, score: now };
  }
  return found;
}

/** One that is there scores 0.38 or more in the reference pictures; what isn't a frame, 0.16 for most of them. */
const IS_FRAME = 0.3;
/** Undefined: the tab isn't there, or something covers it. */
export function findCells(screen: Screen): Cell[] | undefined {
  const scale = screen.height / REFERENCE_HEIGHT;
  const usual = CELLS.map(([x, y]) => ({ x: Math.round((LEFT + x) * scale), y: Math.round((TOP + y) * scale) }));
  // Some of them, far from each other, are enough to tell how far the whole is.
  const some = [0, 4, 20, 35, 47].map((place) => usual[place]!);
  const moved = best(0, 0, 12, 2, (dx, dy) => some.reduce((sum, { x, y }) => sum + frameAt(screen, x + dx, y + dy, scale), 0));
  const cells = CELLS.map(([x, y], place): Cell & { score: number } => {
    const slot = `${x},${y}`;
    const near = best(usual[place]!.x + moved.x, usual[place]!.y + moved.y, 2, 1, (x, y) => frameAt(screen, x, y, scale));
    return { slot, name: NAMES[slot], x: near.x, y: near.y, score: near.score, isSeen: near.score >= IS_FRAME };
  });
  return cells.filter(({ isSeen }) => isSeen).length >= cells.length * 0.8 ? cells : undefined;
}
