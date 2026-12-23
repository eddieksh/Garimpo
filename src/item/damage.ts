// What a weapon does per second. The game writes its damage with quality and the weapon's own
// modifiers already counted, so only the attack speed is left to multiply by.

import type { CopiedItem } from "./item";

/** Lowest and highest damage of a hit. */
export type Hit = [number, number];
export const ELEMENTS = ["fire", "cold", "lightning"] as const;
export type Element = (typeof ELEMENTS)[number];

export interface WeaponDamage {
  physical?: Hit;
  chaos?: Hit;
  elemental: Hit[];
  /** The element of each hit of `elemental`: unknown under the shared "Elemental Damage" title. */
  elements: (Element | undefined)[];
  attacksPerSecond: number;
}

const mean = (hit?: Hit) => (hit ? (hit[0] + hit[1]) / 2 : 0);

export function readDamage(properties: string[]): WeaponDamage | undefined {
  const damage: WeaponDamage = { elemental: [], elements: [], attacksPerSecond: 0 };
  for (const line of properties) {
    const speed = /^Attacks per Second: ([\d.]+)/.exec(line);
    if (speed) damage.attacksPerSecond = +speed[1]!;
    const [, type, values] = /^(\w+) Damage: (.+)/.exec(line) ?? [];
    if (!type || !values) continue;
    const hits = Array.from(values.matchAll(/(\d+)-(\d+)/g), (m): Hit => [+m[1]!, +m[2]!]);
    const element = ELEMENTS.find((e) => e === type.toLowerCase());
    if (element || type === "Elemental") for (const hit of hits) { damage.elemental.push(hit); damage.elements.push(element); }
    else if (type === "Physical") damage.physical = hits[0];
    else if (type === "Chaos") damage.chaos = hits[0];
  }
  return damage.attacksPerSecond ? damage : undefined;
}

export interface WeaponDps {
  physical: number;
  elemental: number;
  chaos: number;
  total: number;
  /** Physical, once brought to 20% quality; only when that can still be done. */
  physicalAtQ20?: number;
}

export function weaponDps(item: CopiedItem): WeaponDps | undefined {
  if (!item.weapon) return undefined;
  const { attacksPerSecond: speed, ...hit } = item.weapon;
  const physical = mean(hit.physical) * speed;
  const chaos = mean(hit.chaos) * speed;
  const elemental = hit.elemental.map(mean).reduce((a, b) => a + b, 0) * speed;
  const dps: WeaponDps = { physical, elemental, chaos, total: physical + elemental + chaos };
  const locked = item.corrupted || item.mirrored || item.sanctified;
  // Quality multiplies the damage by itself, apart from "increased Physical Damage".
  if (physical && !locked && (item.quality ?? 0) < 20) dps.physicalAtQ20 = physical * (1.2 / (1 + (item.quality ?? 0) / 100));
  return dps;
}

/**
 * Elemental DPS split by element. Several elements share one title in the copy; `added` (what the
 * item's "Adds # to #" lines sum to, by element) tells which hit is whose. Undefined if in doubt.
 */
export function elementalDps(item: CopiedItem, added: Partial<Record<Element, Hit>>): Partial<Record<Element, number>> | undefined {
  const split: Partial<Record<Element, number>> = {};
  if (!item.weapon) return split;
  const { elemental, elements, attacksPerSecond } = item.weapon;
  const free = ELEMENTS.filter((e) => !elements.includes(e));
  for (const [i, hit] of elemental.entries()) {
    const same = (other?: Hit) => other?.join() === hit.join();
    let element = elements[i];
    if (!element) {
      const owners = free.filter((e) => same(added[e]));
      const twins = elemental.filter((h, j) => !elements[j] && same(h)).length;
      // Twins may swap: their DPS is the same. More owners than hits, or fewer, and one is a guess.
      if (owners.length !== twins) return undefined;
      element = owners.find((e) => !(e in split))!;
    }
    split[element] = (split[element] ?? 0) + mean(hit) * attacksPerSecond;
  }
  return split;
}

/** No decimals from 10 on. */
export const formatDps = (dps: number) => dps.toFixed(dps < 10 ? 1 : 0);
