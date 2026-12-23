/** How alike two texts are, when one was read off the screen: letters are misread, spaces lost or added. */

/** What Windows' reader takes for something else: digits among letters. */
export const repaired = (read: string) =>
  read
    .replace(/\|/g, "l")
    .replace(/(?<=[a-z])1(?![0-9])/gi, "l")
    .replace(/(?<=[a-z])0(?=[a-z])|\b0(?=[a-z])/gi, "o")
    .replace(/(?<=[a-z])5(?=[a-z])/gi, "s");

/** "Thane Myrk's Rune" → "thane myrks rune". */
export const words = (text: string) => text.toLowerCase().replace(/['’]/g, "").replace(/[^a-z]+/g, " ").trim();
export const letters = (text: string) => words(text).replace(/ /g, "");

/**
 * 1: the same; 0: nothing alike. By the fewest letters to change, add or take away, out of the longer
 * one's. Below `least`, 0 may be said at once.
 */
export function likeness(a: string, b: string, least = 0): number {
  if (a === b) return 1;
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  if (!short.length || short.length < least * long.length) return 0;
  // Changes from the start of `long` to each start of `short`; one letter of `long` after the other.
  const changes = Array.from({ length: short.length + 1 }, (_, count) => count);
  for (let row = 1; row <= long.length; row++) {
    let before = changes[0];
    changes[0] = row;
    for (let at = 1; at <= short.length; at++) {
      const kept = before + (long[row - 1] === short[at - 1] ? 0 : 1);
      before = changes[at];
      changes[at] = Math.min(kept, before + 1, changes[at - 1] + 1);
    }
  }
  return 1 - changes[short.length] / long.length;
}
