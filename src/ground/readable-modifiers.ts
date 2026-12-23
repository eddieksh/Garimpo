/** Which modifiers to look for on the screen: those that what is shown there can have. */
import type { ModData } from "../data/game-data";
import { once } from "../data/once";
import { readItem, type CopiedItem } from "../item/item";
import { desecratedMods, possibleMods, type ModFamily } from "../item/pools";
import { words } from "./likeness";
import type { ScreenLine } from "./lines";

/** Of any level: the Well of Souls offers modifiers above the item's. */
function modifiersOf(item: CopiedItem, data: ModData): ModFamily[] {
  const any = { ...item, itemLevel: 100 };
  const { prefixes, suffixes } = desecratedMods(any, data) ?? possibleMods(any, data) ?? { prefixes: [], suffixes: [] };
  return [...prefixes, ...suffixes];
}

/** A rare item of that base, of which nothing else is known. */
const some = (base: string) => readItem(`Item Class: ?\nRarity: Rare\n?\n${base}\n--------\nItem Level: 100`);

const basesByWords = once((data) => new Map(Object.keys(data.bases).map((base) => [words(base), base])));

/** Those of every class of items, each wording once. */
const everyModifier = once((data): ModFamily[] => {
  const oneOfEach = new Map(Object.entries(data.bases).reverse().map(([base, { itemClass }]) => [itemClass, base]));
  const byWording = new Map<string, ModFamily>();
  for (const base of oneOfEach.values()) {
    const item = some(base);
    for (const family of item ? modifiersOf(item, data) : []) {
      const best = (family.allTiers[0] ?? family.tiers[0])?.text;
      if (best && !byWording.has(best)) byWording.set(best, family);
    }
  }
  return [...byWording.values()];
});

/** Not a currency, an omen, a gem… */
export const canHaveModifiers = (item: CopiedItem, data: ModData) => modifiersOf(item, data).length > 0;

/** The item's; without one, those of the base that is named on the screen; without that, all. */
export function modifiersToRead(item: CopiedItem | null, lines: ScreenLine[], data: ModData): ModFamily[] {
  const own = item ? modifiersOf(item, data) : [];
  if (own.length) return own;
  const named = lines.map(({ text }) => basesByWords(data).get(words(text))).find((base) => base !== undefined);
  const shown = named ? some(named) : null;
  return shown ? modifiersOf(shown, data) : everyModifier(data);
}
