// What makes something else, for certain. The three to one, and what the Tower of Origins joins, are those of
// the game's own table of the bench (poe2db.tw/us/Reforging_Bench); the stacks say it on themselves.

export interface Part { name: string; count: number }
/** `where`: elsewhere than at the bench or in the stash. To show with t(). */
export interface Recipe { parts: Part[]; to: string; where?: string }

const say = (text: string) => text;
const of = (name: string, count: number, to: string): Recipe => ({ parts: [{ name, count }], to });

/** Said by the game on the item itself (crafting-catalogue.json). */
export const STACKS: Recipe[] = [
  of("Transmutation Shard", 10, "Orb of Transmutation"),
  of("Regal Shard", 10, "Regal Orb"),
  of("Chance Shard", 10, "Orb of Chance"),
  of("Artificer's Shard", 10, "Artificer's Orb"),
  of("Simulacrum Splinter", 300, "Simulacrum"),
  of("Breach Splinter", 300, "Revelatory Wombgift"),
];
export const JOINED: Recipe[] = [
  { parts: [{ name: "Origin Spark", count: 1 }, { name: "Origin Cradle", count: 1 }], to: "Origin Core", where: say("made in the Tower of Origins") },
];

/** Three of one make one of the next. The Potent and the Ancient ones aren't in that line. */
export const EMOTIONS = [
  "Diluted Liquid Ire", "Diluted Liquid Guilt", "Diluted Liquid Greed", "Liquid Paranoia", "Liquid Envy", "Liquid Disgust", "Liquid Despair",
  "Concentrated Liquid Fear", "Concentrated Liquid Suffering", "Concentrated Liquid Isolation",
];

const bench = (chain: string[]): Recipe[] => chain.slice(1).map((to, place) => of(chain[place]!, 3, to));

/** `names`: all there are, for the runes and essences, which come in Lesser, plain and Greater. */
export function inOrder(names: string[]): Recipe[] {
  const known = new Set(names);
  const graded = names.flatMap((name) => {
    const plain = /^Lesser (.+ Rune|Essence of .+)$/.exec(name)?.[1];
    return plain ? bench([name, plain, `Greater ${plain}`]) : [];
  });
  return [...STACKS, ...JOINED, ...bench(EMOTIONS), ...graded].filter(({ parts, to }) => known.has(to) && parts.every(({ name }) => known.has(name)));
}
