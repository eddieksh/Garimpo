// What makes something else, for certain.

export interface Recipe { from: string; count: number; to: string }

/** Said by the game on the item itself (crafting-catalogue.json). */
export const STACKS: Recipe[] = [
  { from: "Transmutation Shard", count: 10, to: "Orb of Transmutation" },
  { from: "Regal Shard", count: 10, to: "Regal Orb" },
  { from: "Chance Shard", count: 10, to: "Orb of Chance" },
  { from: "Artificer's Shard", count: 10, to: "Artificer's Orb" },
  { from: "Simulacrum Splinter", count: 300, to: "Simulacrum" },
  { from: "Breach Splinter", count: 300, to: "Revelatory Wombgift" },
];

/** Three of one make one of the next at the Forgemaster's Workbench. The Potent ones aren't here: their order isn't sure. */
export const EMOTIONS = [
  "Diluted Liquid Ire", "Diluted Liquid Guilt", "Diluted Liquid Greed", "Liquid Paranoia", "Liquid Envy", "Liquid Disgust", "Liquid Despair",
  "Concentrated Liquid Fear", "Concentrated Liquid Suffering", "Concentrated Liquid Isolation",
];

const bench = (chain: string[]): Recipe[] => chain.slice(1).map((to, place) => ({ from: chain[place]!, count: 3, to }));

/** `names`: all there are, for the runes, which come in Lesser, plain and Greater. */
export function inOrder(names: string[]): Recipe[] {
  const known = new Set(names);
  const runes = names.flatMap((name) => {
    const plain = /^Lesser (.+ Rune)$/.exec(name)?.[1];
    return plain ? bench([name, plain, `Greater ${plain}`]) : [];
  });
  return [...STACKS, ...bench(EMOTIONS), ...runes].filter(({ from, to }) => known.has(from) && known.has(to));
}
