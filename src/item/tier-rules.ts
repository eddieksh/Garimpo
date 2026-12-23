// What the user makes of each modifier's tiers, in the profile of a build: good, fair or low, and how many
// points. A rule is for all items, or for those of one type.

import type { AffixKind, ModData, ModDef } from "../data/game-data";
import { once } from "../data/once";
import { t } from "../i18n/i18n";
import type { CopiedItem } from "./item";
import { canSpawn, findBaseName, isRelic } from "./pools";
import { classLabel } from "./stat-text";

export type Grade = "good" | "fair" | "low";
export const GRADES: Grade[] = ["low", "fair", "good"];
export const GRADE_COLOURS = { good: "#8fd6a8", fair: "#f0a65a", low: "#ff7a6b" } as const;

/** Both ends in it; empty: all of them. */
export type TierRange = [from: number, to: number] | [];
export interface ItemRule {
  /** The modifier: see `ruleKey`. */
  type: string;
  /** As the game writes it, "Helmets"; "": all. */
  itemClass: string;
  good?: TierRange | null;
  fair?: TierRange | null;
  low?: TierRange | null;
  /** The points of the best tier. The others have less and less. */
  score?: number | null;
  /** Points of a tier's own, from the best. */
  scores?: (number | null)[] | null;
}
export type RuleRanges = Pick<ItemRule, Grade | "score" | "scores">;

/** Rules for all items; those, but for the types that have their own; or only by type. */
export type RuleMode = "global" | "exceptions" | "perType";
export interface ItemRules {
  mode: RuleMode;
  rules: ItemRule[];
}
export const NO_RULES: ItemRules = { mode: "global", rules: [] };

// ---- Finding one

/** The same words are the same rule, whatever the numbers: "+45 to maximum Life" → "# to maximum life".
 *  A modifier of two lines has both, "… / …". */
export const ruleKey = (text: string) => withoutNumbers(text).toLowerCase();
const NUMBER = String.raw`\d+(?:\.\d+)?`;
const NUMBERS = new RegExp(String.raw`[+-]?\(?${NUMBER}(?:-${NUMBER})?\)?`, "g");
const withoutNumbers = (text: string) => text.replace(NUMBERS, "#").split("\n").join(" / ");

export function ruleFor(rules: ItemRules | undefined, type: string, itemClass: string): ItemRule | undefined {
  const of = (where: string) => rules?.rules.find((rule) => rule.type === type && rule.itemClass === where);
  switch (rules?.mode) {
    case "global": return of("");
    case "perType": return of(itemClass);
    default: return of(itemClass) ?? of("");
  }
}
/** Where a rule made on an item goes. */
export const defaultScope = (mode: RuleMode, itemClass: string) => (mode === "perType" ? itemClass : "");

/** In the place of the one there was. With nothing in it, there is none any more. */
export function withRule(rules: ItemRules, type: string, itemClass: string, ranges: RuleRanges | null): ItemRules {
  const { score, scores } = { score: number(ranges?.score), scores: (ranges?.scores ?? []).map(number) };
  while (scores.length && scores[scores.length - 1] === null) scores.pop();
  const said: RuleRanges = {
    ...Object.fromEntries(GRADES.flatMap((grade) => (ranges?.[grade] ? [[grade, inOrder(ranges[grade])]] : []))),
    ...(score !== null && { score }),
    ...(scores.length && { scores }),
  };
  const others = rules.rules.filter((rule) => rule.type !== type || rule.itemClass !== itemClass);
  return { ...rules, rules: Object.keys(said).length ? [...others, { type, itemClass, ...said }] : others };
}
const number = (value: number | null | undefined) => (Number.isFinite(value) ? value! : null);
function inOrder(range: TierRange): TierRange {
  if (range.length < 2) return [];
  const [a, b] = range.map((tier) => Math.max(1, Math.round(tier!))) as [number, number];
  return a < b ? [a, b] : [b, a];
}
export function rangeLabel(range: TierRange): string {
  if (range.length < 2) return t("all tiers");
  const [from, to] = inOrder(range);
  return from === to ? `T${from}` : `T${from}–T${to}`;
}

// ---- What it says of an item

/** A tier may be in two ranges: the better one counts. */
export function gradeOf(rule: ItemRule | undefined, tier: number | undefined): Grade | undefined {
  if (!rule || !tier) return undefined;
  return (["good", "fair", "low"] as const).find((grade) => {
    const range = rule[grade];
    if (!range) return false;
    const [from = 1, to = Infinity] = inOrder(range);
    return tier >= from && tier <= to;
  });
}

/** The rule key of each modifier. Only a detailed copy has what tells them apart. */
export function modTypes(item: CopiedItem, data: ModData): (string | undefined)[] {
  // The rules are of gear: a relic that says the same is another thing.
  if (isRelic(item, data)) return item.mods.map(() => undefined);
  const base = data.bases[findBaseName(item, data) ?? ""];
  return item.mods.map(({ kind, name }) => {
    if (kind !== "prefix" && kind !== "suffix") return undefined;
    const is = (mod: ModDef) => mod.kind === kind && mod.name === name;
    const known = data.mods.find((mod) => is(mod) && (!base || canSpawn(mod, base))) ?? data.desecrated.find(is);
    return known && ruleKey(known.text);
  });
}

export function itemGrades(item: CopiedItem, data: ModData, rules: ItemRules | undefined): (Grade | undefined)[] {
  return modTypes(item, data).map((type, place) => (type === undefined ? undefined : gradeOf(ruleFor(rules, type, item.itemClass), item.mods[place]!.tier)));
}

/** The colour there is most of; of two as many, the worse. */
export function gradeColourOf(grades: (Grade | undefined)[]): string | undefined {
  const count = (grade: Grade) => grades.filter((other) => other === grade).length;
  const [most] = GRADES.filter(count).sort((a, b) => count(b) - count(a));
  return most && GRADE_COLOURS[most];
}

// ---- What there can be rules of (the options' list)

export interface RuleFamily {
  type: string;
  kind: AffixKind;
  text: string;
  /** How many, on the type of item that has the most. */
  tiers: number;
  classes: string[];
}

const gear = (data: ModData) => Object.values(data.bases).filter(({ domain }) => domain === "item");
export const ruleClasses = (data: ModData) => [...new Set(gear(data).map(({ itemClass }) => classLabel(itemClass)))].sort();

export const ruleFamilies = once((data): RuleFamily[] => {
  const bases = gear(data);
  const same = new Map<string, { mod: ModDef; classes: string[] }[]>();
  for (const mod of data.mods) {
    const classes = mod.domain === "item" ? [...new Set(bases.filter((base) => canSpawn(mod, base)).map(({ itemClass }) => classLabel(itemClass)))] : [];
    if (!classes.length || mod.kind === "corrupted") continue;
    const key = ruleKey(mod.text);
    same.set(key, [...(same.get(key) ?? []), { mod, classes }]);
  }
  const all = [...same].map(([type, mods]): RuleFamily => {
    // On one type of item, the tiers are those of one family.
    const tiers = new Map<string, number>();
    for (const { mod, classes } of mods) for (const name of classes) tiers.set(`${name} ${mod.type}`, (tiers.get(`${name} ${mod.type}`) ?? 0) + 1);
    const best = mods.reduce((best, other) => (other.mod.level > best.mod.level ? other : best)).mod;
    return {
      type,
      kind: best.kind as AffixKind,
      text: withoutNumbers(best.text),
      tiers: Math.max(...tiers.values()),
      classes: [...new Set(mods.flatMap(({ classes }) => classes))].sort(),
    };
  });
  return all.sort((a, b) => a.text.localeCompare(b.text));
});
