// A note on the screen under the mouse: held by its middle it moves, by an edge or a corner it grows.
// The mouse is counted in the page's pixels, the window in the screen's: `scale` of these to one of those.

import { LIMITS } from "./note";

export const EDGES = ["n", "s", "e", "w", "ne", "nw", "se", "sw"] as const;
export type Edge = (typeof EDGES)[number];
export interface Place { x: number; y: number; width: number; height: number }
interface Point { screenX: number; screenY: number }

/** Less than this, in the page's pixels, is a click with an unsteady hand. */
const CLICK = 3;

export class Hold {
  /** Once true, it stays so, even back where it began. */
  moved = false;
  constructor(private from: Point, private start: Place, private scale: number, private edge?: Edge) {}

  /** Where the window goes with the mouse there, if it goes anywhere. */
  to({ screenX, screenY }: Point): Place | undefined {
    const [right, down] = [screenX - this.from.screenX, screenY - this.from.screenY];
    this.moved ||= Math.hypot(right, down) >= CLICK;
    if (!this.moved) return undefined;
    const scale = this.scale > 0 ? this.scale : 1;
    const { x, y, width, height } = this.start;
    if (!this.edge) return { x: Math.round(x + right * scale), y: Math.round(y + down * scale), width, height };
    const across = grown("width", x, width, right * scale, this.edge.includes("w") ? -1 : this.edge.includes("e") ? 1 : 0);
    const along = grown("height", y, height, down * scale, this.edge.includes("n") ? -1 : this.edge.includes("s") ? 1 : 0);
    return { x: across.at, y: along.at, width: across.length, height: along.length };
  }
}

/** `side`: the end that is held, -1 the first and 1 the last. The other one stays where it is. */
function grown(which: "width" | "height", at: number, length: number, by: number, side: -1 | 0 | 1) {
  if (!side) return { at, length };
  const [least, most] = LIMITS[which];
  const now = Math.round(Math.min(most, Math.max(least, length + side * by)));
  return { at: side < 0 ? at + length - now : at, length: now };
}
