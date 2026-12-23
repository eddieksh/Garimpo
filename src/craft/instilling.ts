// Instilling: three Liquid Emotions, in order, give an amulet a passive skill. The recipes are GGG's
// (scripts/build-instilling.mjs writes them to data/instilling.json).

import file from "../data/instilling.json";
import type { CopiedItem } from "../item/item";

export interface InstilPassive {
  /** Its number on the passive tree. Two passives may share a name, never a number. */
  skill: number;
  name: string;
  /** One stat per line. */
  effect: string;
  /** First, second, third. */
  emotions: string[];
  /** Given by instilling alone. */
  only: boolean;
}

export const INSTILLING_SOURCE = { version: file.version, commit: file.commit, date: file.date };
export const INSTILLING_EMOTIONS: string[] = file.emotions;
export const INSTIL_PASSIVES = (file.passives as unknown as [number, string, string, number[], number][]).map(
  ([skill, name, effect, recipe, only]): InstilPassive => ({ skill, name, effect, emotions: recipe.map((n) => INSTILLING_EMOTIONS[n]!), only: only === 1 }),
);

const VERB = "Allocates ";
/** For comparing: the game writes curly apostrophes, its data straight ones. */
const flat = (text: string) => text.toLowerCase().replace(/’/g, "'");

export const instilledLine = (passive: InstilPassive) => VERB + passive.name;

/** The passive an enchantment names. No passive: it isn't in the data. Several: the name is shared. */
export function readInstilled(line: string): { name: string; passives: InstilPassive[] } | undefined {
  if (!line.startsWith(VERB)) return undefined;
  const name = line.slice(VERB.length);
  return { name, passives: INSTIL_PASSIVES.filter((p) => flat(p.name) === flat(name)) };
}

/** `index`: where it is among the item's enchantments. */
export interface Instilled { index: number; name: string; passives: InstilPassive[] }
export const instilledOn = (item: CopiedItem): Instilled[] =>
  item.enchants.map((line, index) => ({ index, ...readInstilled(line) })).filter((x): x is Instilled => x.passives !== undefined);

const everyLine = (item: CopiedItem) => item.mods.flatMap((m) => m.lines).concat(item.runes, item.enchants);
/** Other items than amulets can be instilled when they say so. */
export const isRavenTouched = (item: CopiedItem) => everyLine(item).some((line) => line.split(": ").pop() === "Raven-Touched");
export function instilledLimit(item: CopiedItem): number {
  const more = everyLine(item).map((line) => /^Can have (\d+)\D.*additional Instilled Modifier/.exec(line)?.[1]);
  return more.reduce((limit, n) => limit + Number(n ?? 0), 1);
}

/** What can still come out once these are placed. */
export const withEmotions = (placed: string[]) => INSTIL_PASSIVES.filter((p) => placed.every((name, i) => name === p.emotions[i]));
/** What the same three give, placed otherwise. */
export function otherOrders(placed: string[]): InstilPassive[] {
  const bag = (names: string[]) => names.slice().sort().join();
  return placed.length < 3 ? [] : INSTIL_PASSIVES.filter((p) => bag(p.emotions) === bag(placed) && p.emotions.join() !== placed.join());
}

/** Those having every word of the search; the ones that have them in their name come first. */
export function searchPassives(list: InstilPassive[], search: string): InstilPassive[] {
  const words = flat(search).match(/\S+/g) ?? [];
  const has = (text: string) => words.every((word) => flat(text).includes(word));
  const byName = list.filter((p) => has(p.name));
  return words.length ? [...byName, ...list.filter((p) => !byName.includes(p) && has(`${p.name}\n${p.effect}`))] : list;
}

export function emotionMaterials({ emotions }: InstilPassive): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const name of emotions) counts.set(name, (counts.get(name) ?? 0) + 1);
  return Array.from(counts, ([name, count]) => ({ name, count }));
}
