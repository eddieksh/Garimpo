// Deal hunter: what is searched for each item, and whether a listing just put on sale is a deal.
// Pure: the live searches are in src-tauri/src/hunter.rs, the wiring in service.ts.
import { withLiveStatus } from "./query";
import type { Listing } from "../trade/offers";
import { isOwnAccount } from "../trade/offers";
import { FEW_LISTINGS, uniqueOf, type Unique, type UniqueSnapshot } from "../market/unique-prices";

export interface HunterWatch {
  id: string;
  kind: "unique" | "search";
  name: string;
  base: string;
  /** A saved search's query, as the trade site takes it. */
  query?: object;
  /** This item's own discount (%), over the general one. */
  discount?: number;
  /** Top price in Exalted Orbs, instead of the discount. */
  maxExalted?: number;
  enabled: boolean;
}
export interface HunterSettings {
  enabled: boolean;
  discount: number;
  sound: boolean;
  showSeconds: number;
  watches: HunterWatch[];
}

/** Watches on at once (must match hunter.rs). */
export const WATCHES_MAX = 10;
/** The site's own exchange rates differ a little from poe.ninja's: its price filter is wider, and the exact price is checked here. */
const MARGIN = 1.25;

export interface Limit {
  /** Highest price worth an alert, in Exalted Orbs. */
  top: number;
  /** The market's price, when known. */
  market?: number;
  /** The market's price rests on few copies on sale. */
  shaky: boolean;
}

/** What a watch may cost at most; undefined when nothing says so: it then hunts nothing. */
export function limitOf(watch: HunterWatch, discount: number, uniques: UniqueSnapshot | null): Limit | undefined {
  const unique = watch.kind === "unique" ? uniqueOf(uniques, watch.name, watch.base) : undefined;
  const market = unique?.exalted;
  const shaky = !!unique && unique.listings < FEW_LISTINGS;
  if (watch.maxExalted !== undefined && watch.maxExalted > 0) return { top: watch.maxExalted, market, shaky };
  if (!market) return undefined;
  const off = Math.min(Math.max(watch.discount ?? discount, 1), 99);
  return { top: market * (1 - off / 100), market, shaky };
}

/** Up to the next step of a quarter: the market's moves seldom open another live search, whose number
 * a day is limited. `judge` keeps to the exact limit. */
const step = (v: number) => Number((1.25 ** Math.ceil(Math.log(v) / Math.log(1.25) - 1e-9)).toPrecision(2));

/** The search of a watch: Instant Buyout only, under its top price. */
export function watchQuery(watch: HunterWatch, limit: Limit): object {
  const base = watch.kind === "search" && watch.query
    ? watch.query
    : { query: { name: watch.name, type: watch.base, stats: [{ type: "and", filters: [] }] } };
  return withLiveStatus(base, step(Math.max(limit.top * MARGIN, 1)));
}

export interface Deal {
  id: string;
  watchId: string;
  title: string;
  base: string;
  exalted: number;
  amount: number;
  currency: string;
  market?: number;
  /** Under the market, in %. */
  off?: number;
  /** Gain if sold at the market's price, in Exalted Orbs. */
  gain?: number;
  corrupted: boolean;
  shaky: boolean;
  seller: string;
  token: string;
}
export type Verdict = { deal: Deal } | { skip: "notInstant" | "own" | "noPrice" | "unknownCurrency" | "tooDear" };

/** `value`: a trade site currency in Exalted Orbs, undefined when its price isn't known. */
export function judge(listing: Listing, watch: HunterWatch, limit: Limit, value: (currency: string) => number | undefined, account: string | undefined): Verdict {
  if (!listing.hideoutToken) return { skip: "notInstant" };
  if (isOwnAccount(listing.account, account)) return { skip: "own" };
  if (listing.amount === undefined) return { skip: "noPrice" };
  const each = value(listing.currency);
  if (!each || !Number.isFinite(each)) return { skip: "unknownCurrency" };
  const exalted = listing.amount * each;
  if (exalted > limit.top) return { skip: "tooDear" };
  return {
    deal: {
      // The same item put back at another price is another offer.
      id: `${listing.id}:${listing.amount}:${listing.currency}`,
      watchId: watch.id, title: watch.name, base: watch.base, exalted, amount: listing.amount, currency: listing.currency,
      market: limit.market,
      ...(limit.market ? { off: Math.floor((1 - exalted / limit.market) * 100), gain: limit.market - exalted } : {}),
      corrupted: !!listing.corrupted, shaky: limit.shaky, seller: listing.seller, token: listing.hideoutToken,
    },
  };
}

const LONG_NAMES: Record<string, string> = {
  "greater-exalted": "Greater Exalted Orb", "perfect-exalted": "Perfect Exalted Orb",
  "greater-chaos": "Greater Chaos Orb", "perfect-chaos": "Perfect Chaos Orb",
};
/** A trade site currency in Exalted Orbs. `ids`: the site's id of each currency, by name. */
export function currencyValue(id: string, currency: { values: Record<string, number>; units: { exalted?: number } } | null, ids: Record<string, string>): number | undefined {
  if (id === "exalted") return 1;
  const exalted = currency?.units.exalted;
  const name = LONG_NAMES[id] ?? Object.keys(ids).find((n) => ids[n] === id);
  const value = name && currency?.values[name];
  return exalted && value ? value / exalted : undefined;
}

/** The uniques to offer the user, those hunted already left out. With nothing typed: dear ones with many on sale come first,
 * since a price typed wrong is as many times likelier as there are copies. */
export function toHunt(items: Unique[], watches: HunterWatch[], typed: string): Unique[] {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  const isHunted = ({ name, base }: Unique) => watches.some((watch) => watch.kind === "unique" && watch.name === name && watch.base === base);
  const rank = ({ exalted, listings }: Unique) => (words.length ? exalted : listings < FEW_LISTINGS ? 0 : exalted * listings);
  return items.filter((item) => words.every((word) => `${item.name} ${item.base}`.toLowerCase().includes(word)) && !isHunted(item)).sort((a, b) => rank(b) - rank(a));
}
