// A picture of the game, and how much one patch of it is like another.

/** Blue, green, red and one more byte for each pixel, row by row: as Windows gives it. */
export interface Screen { width: number; height: number; data: Uint8Array }

/** The reference pictures were taken at this height. A game window of another one has everything smaller. */
export const REFERENCE_HEIGHT = 1440;

export const fromBase64 = (text: string) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));

/** -1 to 1, whatever the light and the contrast of either; 0 where one of them is flat. */
export function likeness(one: ArrayLike<number>, other: ArrayLike<number>): number {
  const n = one.length;
  let sumA = 0, sumB = 0, squareA = 0, squareB = 0, product = 0;
  for (let i = 0; i < n; i++) {
    const a = one[i]!, b = other[i]!;
    sumA += a;
    sumB += b;
    squareA += a * a;
    squareB += b * b;
    product += a * b;
  }
  const spread = (n * squareA - sumA * sumA) * (n * squareB - sumB * sumB);
  return spread > 0 ? (n * product - sumA * sumB) / Math.sqrt(spread) : 0;
}
