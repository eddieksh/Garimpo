/**
 * Exceptional bases on the ground ("Exceptional Adorned Coat"): what sellers ask for one on the
 * trade site. No price list has them. The label doesn't say what makes the base exceptional (a
 * socket more than usual, or quality over 20%), so this is the lower of the two: a floor.
 */
import { isWhole, splitLabels } from "./ground-prices";
import { matchNames, type ScreenLine } from "./screen-read";

type Units = Partial<Record<"exalted" | "divine" | "chaos", number>>;
const PREFIX = "Exceptional ";
/** The usual most sockets of each kind of item; others have none. */
const SOCKETS: Record<string, number> = {
  "Body Armour": 2, "Two Hand Sword": 2, "Two Hand Axe": 2, "Two Hand Mace": 2, Warstaff: 2, Staff: 2, Bow: 2, Crossbow: 2, Talisman: 2,
  Helmet: 1, Gloves: 1, Boots: 1, Buckler: 1, Targe: 1, CrestShield: 1, TowerShield: 1, Focus: 1,
  "One Hand Sword": 1, "One Hand Axe": 1, "One Hand Mace": 1, Spear: 1, Claw: 1, Dagger: 1, Flail: 1, Wand: 1, Sceptre: 1,
};
const MAX_AGE = 60 * 60_000;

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

/** The middle one of the five cheapest sellers: one bait price alone doesn't make it. */
export function floorPrice(listings: any[], units: Units): number | undefined {
  const bySeller = new Map<string, number>();
  for (const l of listings) {
    const { price, account } = l?.listing ?? {};
    const value = Number(price?.amount) * (units[price?.currency as keyof Units] ?? NaN);
    if (!Number.isFinite(value) || value <= 0) continue;
    const seller = String(account?.name ?? "");
    bySeller.set(seller, Math.min(value, bySeller.get(seller) ?? Infinity));
  }
  const cheapest = [...bySeller.values()].sort((a, b) => a - b).slice(0, 5);
  return cheapest[Math.floor((cheapest.length - 1) / 2)];
}

interface Site {
  search: (league: string, query: object) => Promise<{ id: string; result?: string[] }>;
  fetch: (searchId: string, ids: string[]) => Promise<any[]>;
  now?: () => number;
}

/** Reads a base's floor price (undefined: nobody sells one), kept for an hour. */
export function createBasePrices({ search, fetch, now = Date.now }: Site) {
  const known = new Map<string, { at: number; value: number | undefined }>();
  return async (base: string, itemClass: string, league: string, units: Units): Promise<number | undefined> => {
    const key = `${league}\n${base}`;
    const kept = known.get(key);
    if (kept && now() - kept.at < MAX_AGE) return kept.value;
    const found: number[] = [];
    for (const query of baseQueries(base, itemClass)) {
      const answer = await search(league, query);
      const ids = (answer.result ?? []).slice(0, 10);
      const value = ids.length ? floorPrice(await fetch(answer.id, ids), units) : undefined;
      if (value !== undefined) found.push(value);
    }
    const value = found.length ? Math.min(...found) : undefined;
    known.set(key, { at: now(), value });
    return value;
  };
}
