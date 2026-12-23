/** Lines of text on the game's screen, as Windows' reader gives them, and how they lie. In pixels. */
export interface Box { x: number; y: number; width: number; height: number }
export interface ScreenLine extends Box {
  text: string;
  words?: { text: string; x: number; width: number }[];
  /** In the uniques' colour. */
  unique?: boolean;
}

export const boxOf = ({ x, y, width, height }: Box): Box => ({ x, y, width, height });
export const rightOf = (box: Box) => box.x + box.width;
export const samePlace = (a: Box, b: Box) => a.x === b.x && a.y === b.y;
export const inReadingOrder = <T extends Box>(boxes: T[]): T[] => [...boxes].sort((a, b) => a.y - b.y || a.x - b.x);

/** The most of them that end one above the other, as the lines of a stash or of a list of rewards do. */
export function column<T extends Box>(boxes: T[]): T[] {
  const alignedWith = (one: T) => boxes.filter((other) => Math.abs(rightOf(other) - rightOf(one)) <= one.height * 3);
  return boxes.map(alignedWith).reduce((most, some) => (some.length > most.length ? some : most), []);
}

/** Where there is a list, what is in it: not a name read elsewhere, on the small map say. */
export function listed<T extends Box>(boxes: T[]): T[] {
  const list = column(boxes);
  return list.length < 3 ? boxes : boxes.filter((box) => list.includes(box));
}
