// The search of the official trade site: what is ticked, from which value, and the question it makes. Asking it is
// left to who calls: the site's page in the browser, or the price check.

import type { ModData } from "../data/game-data";
import type { CopiedItem } from "../item/item";
import { needsOwnBase, statLines } from "./price-stats";
import { DEFAULT_TRADE_OPTIONS, knownSaleType, startRarity, type TradeOptions } from "./search-options";
import { tradeRows, type TradeRow, type TradeRows } from "./trade-rows";

export const TRADE_SITE = "https://www.pathofexile.com/trade2/search/poe2";
export const tradeUrl = (query: object, league: string) => `${TRADE_SITE}/${encodeURIComponent(league)}?q=${encodeURIComponent(JSON.stringify(query))}`;

// ---- The values asked for

export interface RowPick {
  checked: boolean;
  min?: number;
  max?: number;
}
export type Picks = Record<string, RowPick>;
/** An item like this one, or its base to craft on. */
export type Preset = "similar" | "base";

/** `percent` of the value, in whole numbers. Under 10 each point counts, and it is asked for as it is. A
 *  negative one may be that much worse. */
export function minimum(value: number, percent: number, negative = false): number {
  if (Math.abs(value) < 10) return Math.round(value * 100) / 100;
  if (percent >= 100) return Math.trunc(value);
  return Math.floor(value * (negative ? 2 - percent / 100 : percent / 100));
}

/** Of a unique, a share of what it could have rolled: 295 of 200 to 300 is nearly the best, and 265 isn't. */
export function uniqueMinimum(value: number, [a, b]: [number, number], percent: number): number {
  const [low, high] = a < b ? [a, b] : [b, a];
  const least = value >= high ? value : Math.max(low, value - ((high - low) * (100 - percent)) / 100);
  return Math.abs(value) < 10 ? Math.round(least * 100) / 100 : Math.floor(least);
}

export function rowPick({ flag, range, parts, value, negative }: TradeRow, checked: boolean, percent: number, unique: boolean): RowPick {
  if (flag) return { checked };
  const least = unique && range && !parts ? uniqueMinimum(value, range, percent) : minimum(value, percent, negative);
  // "20% reduced" is -20% increased: as low as that, or lower.
  return least < 0 && !negative ? { checked, max: least } : { checked, min: least };
}

export function presetPicks(found: TradeRows, preset: Preset, options: TradeOptions): Picks {
  // On these the values are few and small.
  const exact = found.category === "map.tablet" || found.category === "sanctum.relic";
  const percent = exact ? 100 : Math.max(1, Math.min(100, options.minPercent));
  return Object.fromEntries(statLines(found, options).map(({ row, tick }) => [row.key, rowPick(row, tick && preset === "similar", percent, found.unique)]));
}

// ---- The question

type Range = { min?: number; max?: number };
const finite = ({ min, max }: Range): Range => ({ ...(Number.isFinite(min) && { min }), ...(Number.isFinite(max) && { max }) });
const cheapestFirst = (query: object) => ({ query, sort: { price: "asc" } });

export function tradeQuery(found: TradeRows, picks: Picks, options: TradeOptions, item: CopiedItem): object {
  if (item.gem) return gemQuery(item, options.saleType);
  const ticked = found.rows.flatMap((row) => (picks[row.key]?.checked ? [{ target: row.target, value: finite(picks[row.key]!) }] : []));
  const equipment = ticked.filter(({ target }) => target.kind === "equipment").map(({ target, value }) => [target.id, value]);
  const all: object[] = [];
  const oneOf: object[] = [];
  for (const { target, value } of ticked) {
    if (target.kind !== "stat") continue;
    if (target.alts) oneOf.push({ type: "count", value: { min: 1 }, filters: [target.id, ...target.alts].map((id) => ({ id, value, disabled: false })) });
    else {
      // "explicit.stat_…|1234": one of the choices a stat has.
      const [id, option] = target.id.split("|");
      all.push({ id, value: option ? { option: Number(option) } : value, disabled: false });
    }
  }

  const { minItemLevel: level, maxRequiredLevel, rarity } = options;
  const itsBase = found.unique || options.sameBase || needsOwnBase(found);
  const byKind = !!found.category && !(found.resolved && itsBase);
  const filters: Record<string, object> = {
    type_filters: {
      rarity: { option: found.unique ? "unique" : !rarity || rarity === "any" ? "nonunique" : rarity },
      ...(byKind && { category: { option: found.category } }),
      ...(level && Number.isInteger(level) && level >= 1 && level <= 100 && { ilvl: { min: level } }),
    },
    // One that is Corrupted is worth no more than one that isn't: it is compared with both. The others only with
    // what can still be crafted.
    misc_filters: {
      ...(!item.corrupted && { corrupted: { option: "false" } }),
      // It may turn out to be a cheap one: it is worth what others ask for theirs, unidentified too.
      ...(found.unique && item.unidentified && !item.name && { identified: { option: "false" } }),
    },
    req_filters: maxRequiredLevel ? { lvl: { max: maxRequiredLevel } } : {},
    equipment_filters: Object.fromEntries(equipment),
  };
  return cheapestFirst({
    status: { option: knownSaleType(options.saleType) },
    ...(found.unique && item.name && { name: item.name }),
    ...(!byKind && found.resolved && { type: found.base }),
    stats: [{ type: "and", filters: all }, ...oneOf],
    filters: Object.fromEntries(Object.entries(filters).flatMap(([name, asked]) => (Object.keys(asked).length ? [[name, { filters: asked }]] : []))),
  });
}

/** A gem is its name, level, quality and sockets. */
export function gemQuery({ baseType: type, gem, quality = 0, corrupted }: CopiedItem, saleType = DEFAULT_TRADE_OPTIONS.saleType): object {
  const { level, supportSockets: sockets } = gem ?? {};
  return cheapestFirst({
    status: { option: knownSaleType(saleType) },
    type,
    stats: [{ type: "and", filters: [] }],
    filters: {
      type_filters: { filters: { category: { option: "gem" }, quality: { min: quality } } },
      misc_filters: { filters: {
        corrupted: { option: String(corrupted) },
        ...(level !== undefined && { gem_level: { min: level, max: level } }),
        ...(sockets !== undefined && { gem_sockets: { min: sockets } }),
      } },
    },
  });
}

/** The rest has a price elsewhere (Market), or none. Of the unidentified, only a unique can be told by its base. */
export const canPriceCheck = ({ gem, rarity, unidentified }: CopiedItem) =>
  unidentified ? rarity === "Unique" : !!gem || ["Normal", "Magic", "Rare", "Unique"].includes(rarity);

export const withDefaults = (item: CopiedItem, options: Partial<TradeOptions>): TradeOptions => {
  const all = { ...DEFAULT_TRADE_OPTIONS, ...options };
  return { ...all, rarity: all.rarity ?? startRarity(item, all.rarityFilter) };
};
/** As the panel opens, all at once. */
export function tradeSearch(item: CopiedItem, data: ModData, options: Partial<TradeOptions> = {}): { query: object; found: TradeRows } {
  const all = withDefaults(item, options);
  const found = tradeRows(item, data);
  return { found, query: tradeQuery(found, presetPicks(found, "similar", all), all, item) };
}
