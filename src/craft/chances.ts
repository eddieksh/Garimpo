// How likely each modifier is, from the weights poe2db publishes: a weight says how often a tier comes up,
// next to the others that could.

import type { ModFamily } from "../item/pools";

export interface FamilyChance {
  /** From 0 to 1; undefined: no weight is known. */
  chance?: number;
  /** Some of its tiers have no known weight, and aren't counted. */
  partial?: boolean;
}
export interface Chances {
  /** By `familyKey`. */
  families: Map<string, FamilyChance>;
  /** Without every weight, what is counted looks a little likelier than it is. */
  incomplete: boolean;
}
type Kind = ModFamily["kind"];

export const familyKey = ({ kind, type }: Pick<ModFamily, "kind" | "type">) => `${kind}:${type}`;

const sum = (numbers: number[]) => numbers.reduce((all, one) => all + one, 0);
const weightOf = ({ tiers }: ModFamily) => sum(tiers.map(({ weight = 0 }) => weight));
const weightOfAll = (families: ModFamily[]) => sum(families.map(weightOf));

function told(families: ModFamily[], chanceOf: (family: ModFamily) => number): Chances {
  const rows = families.map((family): [string, FamilyChance] => {
    const unknown = family.tiers.filter(({ weight }) => weight === undefined).length;
    return [familyKey(family), unknown === family.tiers.length ? {} : { chance: chanceOf(family), partial: unknown > 0 }];
  });
  return { families: new Map(rows), incomplete: rows.some(([, { chance, partial }]) => chance === undefined || partial === true) };
}

/** When one of these is added. null: nothing is known of any. */
export function familyChances(families: ModFamily[]): Chances | null {
  const all = weightOfAll(families);
  return all > 0 ? told(families, (family) => weightOf(family) / all) : null;
}

/** One side of a Rare item. */
export interface ChaosSide {
  /** What may come. */
  families: ModFamily[];
  used: number;
  max: number;
  /** How many of its modifiers may go. */
  removable: number;
}

/**
 * A Chaos Orb takes one modifier away, whichever, then adds one where there is room: what may come depends on the side
 * the first one was on. That it could be the same again isn't counted.
 * `report`: the sides asked for.
 */
export function chaosChances(sides: Record<"prefix" | "suffix", ChaosSide>, report: ("prefix" | "suffix")[] = ["prefix", "suffix"]): Chances | null {
  const both = ["prefix", "suffix"] as const;
  const removable = sum(both.map((side) => sides[side].removable));
  if (!removable) return null;
  /** By side, what multiplies a weight there to make its chance. */
  const share: Partial<Record<Kind, number>> = {};
  for (const lost of both) {
    const open = both.filter((side) => sides[side].used - Number(side === lost) < sides[side].max);
    const all = sum(open.map((side) => weightOfAll(sides[side].families)));
    if (all > 0) for (const side of open) share[side] = (share[side] ?? 0) + sides[lost].removable / removable / all;
  }
  if (!sum(Object.values(share))) return null;
  return told(report.flatMap((side) => sides[side].families), (family) => weightOf(family) * (share[family.kind] ?? 0));
}

/** Two sides counted each in its own way. */
export function mergeChances(one: Chances | null, other: Chances | null): Chances | null {
  if (!one || !other) return one ?? other;
  return { families: new Map([...one.families, ...other.families]), incomplete: one.incomplete || other.incomplete };
}

/** Of each tier among its family's, by its number. */
export function tierShares({ tiers }: Pick<ModFamily, "tiers">): Map<number, number> {
  const all = sum(tiers.map(({ weight = 0 }) => weight));
  return new Map(all > 0 ? tiers.flatMap(({ tier, weight }) => (weight === undefined ? [] : [[tier, weight / all] as const])) : []);
}

/** "12 %", "4.6 %", "< 0.1 %". */
export function formatChance(chance: number): string {
  const tenths = Math.round(chance * 1000);
  if (chance * 1000 < 1) return "< 0.1 %";
  return `${tenths < 100 ? (tenths / 10).toFixed(1) : Math.round(chance * 100)} %`;
}
