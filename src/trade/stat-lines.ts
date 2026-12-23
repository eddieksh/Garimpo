// One line of an item, as the trade site takes it: which of its stats it is, and how much.

import type { ModData } from "../data/game-data";
import { ELEMENTS, type Element, type Hit } from "../item/damage";
import type { CopiedItem } from "../item/item";
import { statKey } from "../item/stat-text";

// ---- What it says

/** The game writes these after the stat. */
const FIXED = /\s*[—–-]\s*Unscalable Value$/i;
const FROM = /\s*\((?:implicit|rune|enchant|crafted|fractured|desecrated|augmented)\)$/i;
export const lineStat = (line: string) => statKey(line.replace(FIXED, "").replace(FROM, "")).replace(/’/g, "'");

export interface LineValue {
  /** undefined: "Cannot be Frozen" is there or not. */
  value?: number;
  /** Of the tier: "36(33-41)". */
  range?: [low: number, high: number];
}
const NUMBER = String.raw`[+-]?\d+(?:\.\d+)?`;
/** In "1-3" there is no minus. */
const ROLLED = new RegExp(String.raw`((?:(?<!\d)[+-])?\d+(?:\.\d+)?)(?:\((${NUMBER})-(${NUMBER})\))?`, "g");
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** The first number, or the middle of the two of "Adds 4 to 9". */
export function lineValue(line: string): LineValue {
  const numbers = [...line.matchAll(ROLLED)].slice(0, /\badds\b/i.test(line) ? 2 : 1);
  if (!numbers.length) return {};
  const all = (group: number) => mean(numbers.map((found) => Number(found[group])));
  const ranged = numbers.every((found) => found[2] !== undefined);
  return { value: all(1), range: ranged ? [all(2), all(3)] : undefined };
}

// ---- Which stat of the site it is

export interface SiteStat {
  id: string;
  /** Others with the same words: the item may have any of them. */
  alts?: string[];
  /** The site has no "reduced": it is an "increased" under 0. */
  opposite: boolean;
}
export type StatSource = "explicit" | "implicit" | "rune";

/** `local`: it changes the item's own numbers, which the site counts as another stat. */
export function siteStat(stat: string, from: StatSource, local: boolean, data: ModData): SiteStat | undefined {
  const [ids, opposite] = lookUp(data.trade, stat);
  if (!ids) return undefined;
  if (ids.s) return { id: ids.s, opposite };
  if (from === "implicit") {
    const id = (local && ids.il) || ids.i;
    return id ? { id: whole("implicit", id), opposite } : undefined;
  }
  const id = (local && ids.el) || ids.e;
  // A rune's stat has the number of the explicit one. Where that isn't a number, there is none.
  if (!id || (from === "rune" && id.includes("."))) return undefined;
  const others = from === "explicit" && id === ids.e ? ids.ex : undefined;
  return { id: whole(from, id), opposite, ...(others?.length && { alts: others.map((other) => whole("explicit", other)) }) };
}
const whole = (from: StatSource, id: string) => (id.includes(".") ? id : `${from}.stat_${id}`);

/** Those the site has under the words for one. */
const FOR_ONE: Record<string, string> = {
  "# additional rooms are revealed on the trial map": "an additional room is revealed on the trial map",
  "# metres to dodge roll distance": "# metre to dodge roll distance",
};
/** A relic's stats are apart: some have the words of a gear stat. */
export function relicStat(stat: string, data: ModData): SiteStat | undefined {
  const [id, opposite] = lookUp(data.tradeRelics, FOR_ONE[stat] ?? stat);
  return id ? { id, opposite } : undefined;
}

function lookUp<T>(stats: Record<string, T> | undefined, stat: string): [T | undefined, opposite: boolean] {
  if (stats?.[stat]) return [stats[stat], false];
  return [stats?.[stat.replace(/\breduced\b/, "increased").replace(/\bless\b/, "more")], true];
}

// ---- Resistances and added damage

export const RESISTANCES = [...ELEMENTS, "chaos"] as const;
export type Resistance = (typeof RESISTANCES)[number];
/** "#% to fire and chaos resistances". The maximum ones are another thing. */
export function resistancesOf(stat: string): Resistance[] {
  const of = /^#% to (.*)resistances?$/.exec(stat)?.[1];
  if (!of || of.includes("maximum")) return [];
  return RESISTANCES.filter((one) => of.split(" ").includes(one) || (of.includes("all elemental") && one !== "chaos"));
}
export const lineResistances = (line: string): { resistance: Resistance; value: number }[] =>
  resistancesOf(lineStat(line)).map((resistance) => ({ resistance, value: lineValue(line).value ?? 0 }));

export const allLines = ({ mods, runes, enchants }: CopiedItem) => [...mods.flatMap(({ lines }) => lines), ...runes, ...enchants];

/** What "Adds 9 to 15 Fire Damage" adds, by element. */
export function addedElemental(item: CopiedItem): Partial<Record<Element, Hit>> {
  const sums: Partial<Record<Element, Hit>> = {};
  for (const line of allLines(item)) {
    const element = ELEMENTS.find((one) => lineStat(line) === `adds # to # ${one} damage`);
    // Without the tiers' ranges: "Adds 9(5-9) to 15(9-15)".
    const [low, high] = Array.from(line.replace(/\(.*?\)/g, "").matchAll(/\d+/g), Number);
    if (!element || low === undefined || high === undefined) continue;
    const [lows, highs] = sums[element] ?? [0, 0];
    sums[element] = [lows + low, highs + high];
  }
  return sums;
}
