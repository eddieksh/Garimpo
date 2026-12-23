// An item in one number: the points of its modifiers' tiers, by the rules of the profile, and what the user
// calls an item of so many.

import type { ModData } from "../data/game-data";
import type { CopiedItem } from "./item";
import { classLabel } from "./stat-text";
import { modTypes, ruleFor, ruleKey, type ItemRule, type ItemRules } from "./tier-rules";

/** Of the best tier of a modifier without a rule: each counts from the start. */
export const DEFAULT_T1_POINTS = 100;
const oneDecimal = (value: number) => Math.round(value * 10) / 10;
const sum = (points: (number | undefined)[]) => oneDecimal(points.reduce<number>((total, some) => total + (some ?? 0), 0));

/** Each tier has a tenth of the best one's points less than the one before, and never under 0. */
export const autoScore = (best: number, tier: number) => oneDecimal(Math.max(0, best * (1 - (tier - 1) / 10)));
export function tierScore(rule: ItemRule | undefined, tier: number | undefined): number | undefined {
  if (!tier) return undefined;
  return rule?.scores?.[tier - 1] ?? autoScore(rule?.score ?? DEFAULT_T1_POINTS, tier);
}

export const hasScores = (rules: ItemRules | undefined) => rules !== undefined;

export function itemScore(item: CopiedItem, data: ModData, rules: ItemRules | undefined): { total: number; parts: (number | undefined)[] } {
  const parts = modTypes(item, data).map((type, place) => (type === undefined ? undefined : tierScore(ruleFor(rules, type, item.itemClass), item.mods[place]!.tier)));
  return { total: sum(parts), parts };
}

// ---- A listing of the trade site: it only has texts, and tiers written "P6" or "S3"

type Sections = { kind: string; lines: { text: string; tier?: string }[] }[];

export function listingLinePoints(sections: Sections, itemClass: string, rules: ItemRules | undefined): (number | undefined)[][] {
  return sections.map(({ kind, lines }) => lines.map(({ text, tier = "" }, place) => {
    const number = Number(tier.match(/\d+/)?.[0] ?? 0);
    if (!number || !["explicit", "fractured", "desecrated"].includes(kind)) return undefined;
    // The second line of a modifier comes without a tier. The rule may be of both.
    const second = lines[place + 1];
    const both = second && !second.tier ? ruleFor(rules, ruleKey(`${text}\n${second.text}`), itemClass) : undefined;
    return tierScore(ruleFor(rules, ruleKey(text), itemClass) ?? both, number);
  }));
}
export const listingScore = (sections: Sections, itemClass: string, rules: ItemRules | undefined) =>
  hasScores(rules) ? sum(listingLinePoints(sections, itemClass, rules).flat()) : undefined;

// ---- Verdicts

type Look = "highlight" | "normal" | "dim";
interface Level { min: number | null; max?: number | null; label: string; color?: string; listing?: string }
export interface Verdict { label: string; rank: number; of: number; color: string; listing: Look }

/** `rank` of `of` levels, from 0. Without a colour of its own: red, orange or green by its place. */
export const verdictColor = ({ rank, of, color }: { rank: number; of: number; color?: string }): string =>
  color || ["#ff8a8a", "#f0a65a", "#8fd6a8"][Math.round((2 * rank) / Math.max(1, of - 1))]!;

/** In the search's results, the best level stands out and the worst fades, unless the user chose. */
export function listingLook({ rank, of, listing }: { rank: number; of: number; listing?: string }): Look {
  if (listing === "highlight" || listing === "normal" || listing === "dim") return listing;
  if (of < 2) return "normal";
  return rank === 0 ? "dim" : rank === of - 1 ? "highlight" : "normal";
}

/** A score on the limit of two levels is of the higher. */
export function verdict(score: number, levels: Level[]): Verdict | undefined {
  const named = levels.filter(({ label }) => label.trim()).map((level, rank) => ({ ...level, rank, from: level.min ?? -Infinity }));
  const [level] = named.filter(({ from, max }) => score >= from && score <= (max ?? Infinity)).sort((a, b) => (a.from === b.from ? b.rank - a.rank : b.from - a.from));
  if (!level) return undefined;
  const place = { ...level, of: named.length };
  return { label: level.label, rank: level.rank, of: named.length, color: verdictColor(place), listing: listingLook(place) };
}

/** Undefined: nothing on it has points. */
export function itemVerdict(item: CopiedItem, data: ModData, rules: ItemRules | undefined, levels: Level[]) {
  if (!rules) return undefined;
  const { total, parts } = itemScore(item, data, rules);
  return parts.some((points) => points !== undefined) ? { total, verdict: verdict(total, levels) } : undefined;
}

// ---- Which items have a score

/** In the list of types, all the uniques. */
export const UNIQUE_TYPE = "Unique";
/** A unique isn't measured by its tiers, and charms and flasks would always look bad. */
export const DEFAULT_SKIP = [UNIQUE_TYPE, "Charms", "Life Flasks", "Mana Flasks", "Coins", "Tablets", "Relics"];

export function scoreSkipped({ itemClass, rarity }: { itemClass: string; rarity: string }, skip = DEFAULT_SKIP): boolean {
  // The game writes some of them without the "s".
  const names = [itemClass, `${itemClass}s`];
  return names.includes("Relics") || skip.some((type) => names.includes(type) || (type === UNIQUE_TYPE && rarity === "Unique"));
}
/** The last three aren't among the data's bases. */
export function scoreTypes(data: ModData): string[] {
  const known = Object.values(data.bases).filter(({ domain }) => ["item", "flask", "misc"].includes(domain));
  return [...new Set([...known.map(({ itemClass }) => classLabel(itemClass)), "Coins", "Tablets", "Relics"])].sort();
}
