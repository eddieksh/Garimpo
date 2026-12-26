/**
 * The lowest price on the trade site for the items on the ground: uniques, and exceptional bases
 * ("Exceptional Adorned Coat"), which no price list has. The label doesn't say what makes the base
 * exceptional (a socket more than usual, or quality over 20%): the lower of the two is kept.
 */
import { isWhole, splitLabels } from "../ground/ground-prices";
import type { ScreenLine } from "../ground/lines";
import { matchNames } from "../ground/name-match";

type Units = Partial<Record<"exalted" | "divine" | "chaos", number>>;
const PREFIX = "Exceptional ";
/** The usual most sockets of each kind of item; others have none. */
const SOCKETS: Record<string, number> = {
  "Body Armour": 2, "Two Hand Sword": 2, "Two Hand Axe": 2, "Two Hand Mace": 2, Warstaff: 2, Staff: 2, Bow: 2, Crossbow: 2, Talisman: 2,
  Helmet: 1, Gloves: 1, Boots: 1, Buckler: 1, Targe: 1, CrestShield: 1, TowerShield: 1, Focus: 1,
  "One Hand Sword": 1, "One Hand Axe": 1, "One Hand Mace": 1, Spear: 1, Claw: 1, Dagger: 1, Flail: 1, Wand: 1, Sceptre: 1,
};
const MAX_AGE = 15 * 60_000;

export interface ExceptionalLabel {
  base: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The exceptional bases named on screen. */
export function exceptionalBases(lines: ScreenLine[], bases: Record<string, { itemClass: string }>): ExceptionalLabel[] {
  const labels = splitLabels(lines).filter((l) => /^\W*exc[a-z]{2,}t[a-z]{2,4}l\s/i.test(l.text));
  if (!labels.length) return [];
  const names = Object.keys(bases).filter((name) => SOCKETS[bases[name].itemClass]).map((name) => PREFIX + name);
  return matchNames(labels, names).filter((m) => isWhole(m.text, m.name)).map(({ name, x, y, width, height }) => ({ base: name.slice(PREFIX.length), x, y, width, height }));
}

export function baseQueries(base: string, itemClass: string): object[] {
  const search = (type: object, more: object) => ({
    query: { type: base, status: { option: "securable" }, stats: [{ type: "and", filters: [] }], filters: { type_filters: { filters: { rarity: { option: "normal" }, ...type } }, ...more } },
    sort: { price: "asc" },
  });
  return [search({}, { equipment_filters: { filters: { rune_sockets: { min: (SOCKETS[itemClass] ?? 1) + 1 } } } }), search({ quality: { min: 21 } }, {})];
}

/** The unique, whatever its rolls. */
export const uniqueQuery = (name: string, base: string): object => ({
  query: { name, type: base, status: { option: "securable" }, stats: [{ type: "and", filters: [] }] },
  sort: { price: "asc" },
});

/** Any unique of the base that nobody has identified: what one is worth as it lies there, whatever it may turn out to be. */
export const unidentifiedQuery = (base: string): object => ({
  query: {
    type: base, status: { option: "securable" }, stats: [{ type: "and", filters: [] }],
    filters: { type_filters: { filters: { rarity: { option: "unique" } } }, misc_filters: { filters: { identified: { option: "false" } } } },
  },
  sort: { price: "asc" },
});

/** The lowest price asked. Instant Buyout only (see the queries): a real offer, not a bait that is never answered. */
export function lowestPrice(listings: any[], units: Units): number | undefined {
  const values = listings
    .map((l) => Number(l?.listing?.price?.amount) * (units[l?.listing?.price?.currency as keyof Units] ?? NaN))
    .filter((v) => Number.isFinite(v) && v > 0);
  return values.length ? Math.min(...values) : undefined;
}

interface Site {
  search: (league: string, query: object) => Promise<{ id: string; result?: string[] }>;
  fetch: (searchId: string, ids: string[]) => Promise<any[]>;
  now?: () => number;
}

/** Reads the lowest price several searches find (undefined: nobody sells one), kept for a while. */
export function createMarketPrices({ search, fetch, now = Date.now }: Site) {
  const known = new Map<string, { at: number; value: number | undefined }>();
  return async (queries: object[], league: string, units: Units): Promise<number | undefined> => {
    const key = JSON.stringify([league, queries]);
    const kept = known.get(key);
    if (kept && now() - kept.at < MAX_AGE) return kept.value;
    const found: number[] = [];
    for (const query of queries) {
      const answer = await search(league, query);
      const ids = (answer.result ?? []).slice(0, 10);
      const value = ids.length ? lowestPrice(await fetch(answer.id, ids), units) : undefined;
      if (value !== undefined) found.push(value);
    }
    const value = found.length ? Math.min(...found) : undefined;
    known.set(key, { at: now(), value });
    return value;
  };
}
