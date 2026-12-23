// What the price check adds to the item's rows: the filters set under them, the uniques an
// unidentified item can be, one line per seller, and a warning when the prices look set up.
// The ideas come from Exiled Exchange 2's price check (docs/EE2-LICENSE.txt).
import { maxAffixes, type ParsedItem } from "../item/parser";
import type { Listing } from "./trade-listing";
import type { Unique, UniqueSnapshot } from "../market/unique-prices";

const say = (text: string) => text;

/** Ages the trade site can limit a search to (its "Listed" filter), "" for any. */
export const LISTED: { id: string; label: string }[] = [
  { id: "", label: say("Any time") },
  { id: "1hour", label: say("1 hour") },
  { id: "12hours", label: say("12 hours") },
  { id: "1day", label: say("1 day") },
  { id: "3days", label: say("3 days") },
  { id: "1week", label: say("1 week") },
  { id: "2weeks", label: say("2 weeks") },
  { id: "1month", label: say("1 month") },
];

export interface PriceFilters {
  /** One of LISTED. */
  listed: string;
  /** Only items as this one: Corrupted or not, neither Mirrored nor Sanctified. Off: any. Unset: as
   *  the search has it (Corrupted items left out, unless this one is). */
  sameState?: boolean;
  minQuality?: number;
  minSockets?: number;
  /** Free prefixes and suffixes, at least. */
  freePrefixes?: number;
  freeSuffixes?: number;
}
export const noFilters = (): PriceFilters => ({ listed: "" });

/** Free prefixes and suffixes of an item that can still be crafted, else none. */
export function freeAffixes(item: ParsedItem): { prefixes: number; suffixes: number } {
  const none = { prefixes: 0, suffixes: 0 };
  // Without the advanced copy, prefixes and suffixes can't be told apart.
  if (!item.isAdvancedCopy || item.unidentified || item.corrupted || item.mirrored || item.sanctified) return none;
  if (item.itemClass === "Waystones") return none;
  const max = maxAffixes(item);
  const free = (kind: "prefix" | "suffix") => Math.max(0, max - item.mods.filter((m) => m.kind === kind).length);
  return { prefixes: free("prefix"), suffixes: free("suffix") };
}

/** The search with those filters, its own ones kept. */
export function withFilters(source: object, f: PriceFilters, item: ParsedItem): object {
  const search = JSON.parse(JSON.stringify(source)) as { query: { stats?: any[]; filters?: Record<string, any> } };
  const groups = (search.query.filters ??= {});
  const set = (group: string, id: string, value: unknown) => {
    (groups[group] ??= {}).filters ??= {};
    groups[group].filters[id] = value;
  };
  if (LISTED.some((l) => l.id && l.id === f.listed)) set("trade_filters", "indexed", { option: f.listed });
  // One offer per seller: the same person's twenty copies don't make the market.
  if (!item.gem) set("trade_filters", "collapse", { option: "true" });
  if (f.sameState && item.corrupted) set("misc_filters", "corrupted", { option: "true" });
  if (f.sameState === false) delete groups.misc_filters?.filters?.corrupted;
  else if (!item.gem && item.rarity !== "Unique") {
    if (!item.mirrored) set("misc_filters", "mirrored", { option: "false" });
    if (!item.sanctified) set("misc_filters", "sanctified", { option: "false" });
  }
  if (!item.gem) {
    if (f.minQuality) set("type_filters", "quality", { min: f.minQuality });
    if (f.minSockets) set("equipment_filters", "rune_sockets", { min: f.minSockets });
    const free = [["prefix", f.freePrefixes], ["suffix", f.freeSuffixes]] as const;
    const wanted = free.filter(([, n]) => n).map(([side, n]) => ({ id: `pseudo.pseudo_number_of_empty_${side}_mods`, value: { min: n }, disabled: false }));
    if (wanted.length) (search.query.stats ??= []).push({ type: "and", filters: wanted });
  }
  return search;
}

/** The uniques an unidentified item of this base can be, dearest first. */
export function possibleUniques(item: ParsedItem, base: string, snapshot: UniqueSnapshot | null, league: string): Unique[] {
  if (item.rarity !== "Unique" || !item.unidentified || item.name || snapshot?.league !== league) return [];
  return snapshot.items.filter((u) => u.base === base).sort((a, b) => b.exalted - a.exalted);
}

export type SellerListing = Listing & { times: number };
/** The same seller asking the same price several times: one line, counted. */
export function bySeller(listings: Listing[]): SellerListing[] {
  const out: SellerListing[] = [];
  for (const l of listings) {
    const same = l.account ? out.find((o) => o.account === l.account && o.currency === l.currency && o.amount === l.amount) : undefined;
    if (same) same.times++;
    else out.push({ ...l, times: 1 });
  }
  return out;
}

/** What these offers say an item costs: the cheapest, and the middle of the ten cheapest, in Exalted. */
export function priceRange(listings: Listing[], units: Partial<Record<string, number>>): { low: number; typical: number; of: number } | undefined {
  const values = listings
    .map((l) => ((l.amount ?? NaN) * (units[l.currency] ?? NaN)) / (units.exalted ?? NaN))
    .filter((v) => Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b)
    .slice(0, 10);
  if (values.length < 3) return undefined;
  const half = values.length >> 1;
  return { low: values[0]!, typical: values.length % 2 ? values[half]! : (values[half - 1]! + values[half]!) / 2, of: values.length };
}

const USUAL = ["exalted", "divine", "chaos"];
/** The cheapest offers are nearly all in odd currencies: often bait, put up to pull the price down. */
export function looksPriceFixed(listings: Listing[]): boolean {
  return listings.length >= 8 && listings.filter((l) => USUAL.includes(l.currency)).length * 3 < listings.length;
}

/** What to write on the item to sell it at this price ("~b/o 5 divine"): whole orbs only. */
export function priceNote(exalted: number, divineRate: number | undefined): string | undefined {
  if (!Number.isFinite(exalted) || exalted <= 0) return undefined;
  const divines = divineRate ? Math.round(exalted / divineRate) : 0;
  // In Divine Orbs when rounding doesn't change the price.
  if (divineRate && divines >= 1 && Math.abs(divines * divineRate - exalted) <= exalted * 0.05) return `~b/o ${divines} divine`;
  return Math.round(exalted) >= 1 ? `~b/o ${Math.round(exalted)} exalted` : undefined;
}

/** The price the item is on sale for, from its own note, in Exalted Orbs. */
export function notedPrice(note: string | undefined, units: Partial<Record<string, number>>): number | undefined {
  const m = /^~(?:b\/o|price)\s+(\d+(?:\.\d+)?)(?:\/(\d+))?\s+([a-z-]+)$/.exec(note?.trim() ?? "");
  const value = m && (Number(m[1]) / Number(m[2] ?? 1)) * ((units[m[3]!] ?? NaN) / (units.exalted ?? NaN));
  return value && Number.isFinite(value) ? value : undefined;
}
/** How the item's own price stands among the offers. */
export const ownPriceSays = (own: number, range: { low: number; typical: number }): string =>
  own < range.low * 0.95 ? "cheaper than every offer" : own > range.typical * 1.15 ? "above the typical price" : "in line with the offers";
