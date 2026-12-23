// The count in the corner of each stack, read by its look: the game draws every digit the same way each time.
//
// All the counts of a picture have one size (the player chooses it in the game's options) and one place in their
// cell. Both are told first, from all of them together; then each one is read there and nowhere else. A white mark
// among the digits that none of them explains makes the count unknown: a wrong one is worse than none.

import { fromBase64, likeness, type Screen } from "./screen";
import sizes from "./stack-digits.json";

interface Shape { sign: string; width: number; pixels: Uint8Array }
/** The signs of one text size. All have the same rows, and one pixel of what is around them on each side. */
interface Alphabet { height: number; left: [number, number]; bottom: [number, number]; shapes: Shape[] }
type Saved = Record<string, { height: number; startX: number[]; baseline: number[]; glyphs: Record<string, { w: number; data: string }> }>;

const LONGEST = 7;
/** Those that are there score 0.75 or more, even over the brightest of items. */
const IS_SIGN = 0.72;
const MAY_BE_SIGN = 0.6;
/** How much better than any other sign. */
const IS_CLEAR = 0.03;
/** Pixels between where a sign ends and the next one starts. A decimal point needs more room than there is. */
const NEARER = 1, FARTHER = 2;
const WHITE = 180, DARK = 110;
/** Of what is around a digit, 0.55 or more is dark. */
const HAS_EDGE = 0.45;

const alphabets = Object.fromEntries(Object.entries(sizes as Record<string, Saved>).map(([screenHeight, saved]) => [
  screenHeight,
  Object.values(saved).map(({ height, startX, baseline, glyphs }): Alphabet => ({
    height, left: [startX[0]! - 1, startX[1]! + 1], bottom: [baseline[0]! - 1, baseline[1]! + 1],
    shapes: Object.entries(glyphs).map(([sign, { w, data }]) => ({ sign, width: w, pixels: fromBase64(data) })),
  })),
]));
export const READABLE_HEIGHTS = Object.keys(alphabets).map(Number);

interface Corner { x: number; y: number }
interface Sign { sign: string; left: number; width: number; score: number; isClear: boolean }

/** Reads the count of each corner. Undefined: there is none, or it can't be told. */
export function readCounts(screen: Screen, corners: Corner[]): (string | undefined)[] {
  const { width, height, data } = screen;
  const at = (x: number, y: number) => 4 * (y * width + x);
  const whiteness = (x: number, y: number) => { const i = at(x, y); return Math.min(data[i]!, data[i + 1]!, data[i + 2]!); };
  const isIn = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height;

  /** The sign that is most alike, starting between two places of the row that ends at `bottom`. */
  function look(corner: Corner, { height, shapes }: Alphabet, bottom: number, from: number, to: number): Sign {
    const top = corner.y + bottom - height + 1;
    const scores = shapes.map(({ sign, width, pixels }) => {
      let best = { sign, width, left: from, score: -1 };
      const patch = new Uint8Array(pixels.length);
      for (let left = from; left <= to; left++) {
        const x0 = corner.x + left;
        if (!isIn(x0, top) || !isIn(x0 + width - 1, top + height - 1)) continue;
        for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) patch[y * width + x] = whiteness(x0 + x, top + y);
        const score = likeness(patch, pixels);
        if (score > best.score) best = { ...best, left, score };
      }
      return best;
    }).sort((one, other) => other.score - one.score);
    return { ...scores[0]!, isClear: scores[0]!.score - scores[1]!.score >= IS_CLEAR };
  }

  // ---- The size and the row, of all of them

  let chosen: { alphabet: Alphabet; bottom: number; sum: number } | undefined;
  for (const alphabet of alphabets[height] ?? []) for (let bottom = alphabet.bottom[0]; bottom <= alphabet.bottom[1]; bottom++) {
    const sum = corners.reduce((all, corner) => all + Math.max(0, look(corner, alphabet, bottom, ...alphabet.left).score - 0.6), 0);
    if (sum > (chosen?.sum ?? 0)) chosen = { alphabet, bottom, sum };
  }
  if (!chosen) return corners.map(() => undefined);
  const { alphabet, bottom } = chosen;

  /** Past the last sign, where another of the same count could start. */
  const after = Math.max(8, Math.round(alphabet.height * 0.45));

  // ---- Each count

  function read(corner: Corner): string | undefined {
    const signs: Sign[] = [];
    let next = look(corner, alphabet, bottom, ...alphabet.left);
    while (next.score >= IS_SIGN && signs.length < LONGEST) {
      if (!next.isClear) return undefined;
      signs.push(next);
      const end = next.left + next.width;
      next = look(corner, alphabet, bottom, end - NEARER, end + FARTHER);
    }
    return signs.length && !goesOn(corner, signs) ? signs.map(({ sign }) => sign).join("") : undefined;
  }

  /** The count goes on: another sign follows a little further, past a decimal point that no shape is like; or there is
   *  something else as tall as a digit, white and with a dark edge as they are. What shines on an item has no such edge. */
  function goesOn(corner: Corner, signs: Sign[]): boolean {
    const last = signs[signs.length - 1]!;
    const end = last.left + last.width;
    if (look(corner, alphabet, bottom, end + FARTHER, end + after).score >= MAY_BE_SIGN) return true;
    const [left, right] = [signs[0]!.left - 1, end + after];
    const top = bottom - alphabet.height + 1;
    const isRead = (x: number) => signs.some((sign) => x >= sign.left && x < sign.left + sign.width);
    const isWhite = (x: number, y: number) => isIn(corner.x + x, corner.y + y) && whiteness(corner.x + x, corner.y + y) > WHITE;
    const isDark = (x: number, y: number) => {
      const i = at(corner.x + x, corner.y + y);
      return Math.max(data[i]!, data[i + 1]!, data[i + 2]!) < DARK;
    };
    const seen = new Set<string>();
    for (let y0 = top; y0 <= bottom; y0++) for (let x0 = left; x0 <= right; x0++) {
      if (isRead(x0) || seen.has(`${x0},${y0}`) || !isWhite(x0, y0)) continue;
      // Everything white that touches it, but for what was read.
      const mark: [number, number][] = [[x0, y0]];
      const edge = new Map<string, boolean>();
      seen.add(`${x0},${y0}`);
      for (const [x, y] of mark) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const [nx, ny] = [x + dx, y + dy];
        const key = `${nx},${ny}`;
        if (seen.has(key) || !isIn(corner.x + nx, corner.y + ny) || isRead(nx)) continue;
        if (!isWhite(nx, ny)) edge.set(key, isDark(nx, ny));
        else if (nx <= right + alphabet.height && ny >= top - 2 && ny <= bottom + 2) {
          seen.add(key);
          mark.push([nx, ny]);
        }
      }
      const isTall = Math.max(...mark.map(([, y]) => y)) - y0 >= alphabet.height * 0.4;
      const hasEdge = [...edge.values()].filter(Boolean).length >= edge.size * HAS_EDGE;
      if (hasEdge && isTall) return true;
    }
    return false;
  }
  return corners.map(read);
}
