// What the trade site adds up by itself ("total maximum Life"), and of which stats.

import { ELEMENTS } from "../item/damage";
import { resistancesOf } from "./stat-lines";

export interface SiteTotal { id: string; label: string }
export interface Share {
  total: SiteTotal;
  /** How much of the total a point of the stat is. */
  times: number;
  /** Not the total's own stat: Strength gives Life. */
  indirect?: boolean;
}

const total = (id: string, label: string): SiteTotal => ({ id: `pseudo.pseudo_total_${id}`, label: `total ${label}` });
const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);
const LIFE = total("life", "maximum Life");
const MANA = total("mana", "maximum Mana");
const ENERGY_SHIELD = total("energy_shield", "maximum Energy Shield");
export const ELEMENTAL = total("elemental_resistance", "Elemental Resistance");

const ATTRIBUTES = ["strength", "dexterity", "intelligence"];
/** The site's searches showed it in December 2026: 2 Life for each Strength, 2 Mana for each Intelligence. */
const GIVES: Record<string, SiteTotal> = { strength: LIFE, intelligence: MANA };

/** `own`: it changes the item's own defence, and is counted there. */
export function sharesOf(stat: string, own: boolean): Share[] {
  if (stat === "# to maximum life") return [{ total: LIFE, times: 1 }];
  if (stat === "# to maximum mana") return [{ total: MANA, times: 1 }];
  if (stat === "# to maximum energy shield") return own ? [] : [{ total: ENERGY_SHIELD, times: 1 }];
  // "… per level" isn't: how much it is, the item doesn't say.
  const words = /^# to ((?:all attributes|strength|dexterity|intelligence)(?: and \w+)?)$/.exec(stat)?.[1];
  if (words) {
    const those = ATTRIBUTES.filter((one) => words === "all attributes" || words.includes(one));
    return [
      ...those.map((one) => ({ total: total(one, `to ${capital(one)}`), times: 1 })),
      ...those.flatMap((one) => (GIVES[one] ? [{ total: GIVES[one], times: 2, indirect: true }] : [])),
    ];
  }
  return resistancesOf(stat).map((one) => ({ total: total(`${one}_resistance`, `to ${capital(one)} Resistance`), times: 1 }));
}

export const isElemental = ({ id }: SiteTotal) => ELEMENTS.some((one) => id === `pseudo.pseudo_total_${one}_resistance`);
