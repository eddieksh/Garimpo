// Whether a cell is empty: only when it looks just like the same cell of a reference picture, which had nothing in it.
// A cell where no count is seen isn't enough: something could cover it.

import references from "./empty-templates.json";
import { fromBase64, REFERENCE_HEIGHT, type Screen } from "./screen";

const known = references.map(({ slot, height, data }) => ({ slot, height, pixels: fromBase64(data) }));
const INSIDE = { from: 8, to: 84, step: 4 };
const REACH = 16;
/** Of a colour of one pixel, and of all of them on average. */
const MOST = 12, MEAN = 3;

export function isEmptyCell({ width, height, data }: Screen, slot: string, left: number, top: number): boolean {
  const scale = height / REFERENCE_HEIGHT;
  const steps: number[] = [];
  for (let at = INSIDE.from; at < INSIDE.to; at += INSIDE.step) steps.push(Math.round(at * scale));

  function isLike(pixels: Uint8Array, x0: number, y0: number): boolean {
    let place = 0, sum = 0;
    for (const dy of steps) for (const dx of steps) {
      const [x, y] = [x0 + dx, y0 + dy];
      if (x < 0 || y < 0 || x >= width || y >= height) return false;
      for (let colour = 0; colour < 3; colour++) {
        const difference = Math.abs(data[4 * (y * width + x) + colour]! - pixels[place++]!);
        sum += difference;
        if (difference > MOST || sum > MEAN * place) return false;
      }
    }
    return place === pixels.length;
  }
  return known.some((reference) => {
    if (reference.slot !== slot || reference.height !== height) return false;
    for (let dy = -REACH; dy <= REACH; dy++) for (let dx = -REACH; dx <= REACH; dx++) if (isLike(reference.pixels, left + dx, top + dy)) return true;
    return false;
  });
}
