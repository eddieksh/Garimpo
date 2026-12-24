// The market view's list: uniques and currency-like items together, in Exalted Orbs.
import { writeNumber } from "../i18n/i18n";
import type { Trend } from "./prices";
import type { PriceAlert } from "./alerts";
import { FEW_LISTINGS, type UniqueSnapshot } from "./unique-prices";

export interface MarketRow {
  key: string;
  name: string;
  /** A unique's base; "" for a currency or a material. */
  base: string;
  exalted: number;
  /** Over 7 days, in %; undefined: not known. */
  change?: number;
  days: (number | null)[];
  /** A unique: copies on sale. */
  listings?: number;
  /** A currency or a material: traded an hour, in Exalted Orbs. */
  volume?: number;
  /** Too few copies on sale for the price to mean much. */
  shaky: boolean;
  /** Its page on poe.ninja, after the league. */
  page?: string;
}

interface CurrencyPrices {
  values: Record<string, number>;
  units: { exalted?: number };
  trends?: Record<string, Trend>;
  pages?: Record<string, string>;
}

export function marketRows(currency: CurrencyPrices | null, uniques: UniqueSnapshot | null): MarketRow[] {
  const rows: MarketRow[] = (uniques?.items ?? []).map((u) => ({
    key: `${u.name}\n${u.base}`, name: u.name, base: u.base, exalted: u.exalted, change: u.change, days: u.days,
    listings: u.listings, shaky: u.listings < FEW_LISTINGS, page: u.page,
  }));
  const exalted = currency?.units.exalted;
  if (currency && exalted)
    for (const [name, value] of Object.entries(currency.values)) {
      const trend = currency.trends?.[name];
      rows.push({
        key: name, name, base: "", exalted: value / exalted, change: trend?.change, days: trend?.days ?? [],
        volume: trend?.volume === undefined ? undefined : trend.volume / exalted, shaky: false, page: currency.pages?.[name],
      });
    }
  return rows;
}

export type MarketKind = "all" | "followed" | "unique" | "currency";
export type MarketTrend = "all" | "up" | "down";
export type MarketSort = "price" | "change" | "activity" | "name";
export interface MarketFilter {
  text: string;
  kind: MarketKind;
  trend: MarketTrend;
  /** Lowest price shown, in Exalted Orbs. */
  min: number;
  /** Uniques with too few copies on sale left out. */
  solid: boolean;
  sort: MarketSort;
}

/** Smaller moves are noise. */
export const MOVE = 5;

/** An item followed, with its price in Exalted Orbs when it was added. */
export interface FollowedItem {
  name: string;
  base: string;
  exalted: number;
  since: number;
  /** Tell when the market reaches a price (alerts.ts). */
  alert?: PriceAlert;
}
export const isSame = (a: { name: string; base: string }, b: { name: string; base: string }) => a.name === b.name && a.base === b.base;

/** The items followed, with or without it. */
export const toggleFollowed = (list: FollowedItem[], r: MarketRow, now: number): FollowedItem[] =>
  list.some((x) => isSame(x, r)) ? list.filter((x) => !isSame(x, r)) : [...list, { name: r.name, base: r.base, exalted: r.exalted, since: now }];

/** Each item followed, its row in the market (none: not priced now) and its move since it was added, in %. */
export function followedRows(rows: MarketRow[], list: FollowedItem[]): { item: FollowedItem; row?: MarketRow; since?: number }[] {
  return list.map((item) => {
    const row = rows.find((r) => isSame(r, item));
    return { item, row, since: row && item.exalted > 0 ? (row.exalted / item.exalted - 1) * 100 : undefined };
  });
}

/** Fewer copies on sale, less traded in an hour (in Exalted Orbs) or fewer days known: the week's change is mostly noise (+16000%). */
const STEADY = { listings: 20, volume: 5000, days: 5 };
/** The biggest moves of the week: prices that mean something, from `min` Exalted Orbs up. */
export const movers = (rows: MarketRow[], trend: "up" | "down", min: number, count: number) =>
  filterRows(rows.filter((r) => (r.base ? (r.listings ?? 0) >= STEADY.listings : (r.volume ?? 0) >= STEADY.volume) && r.days.filter((d) => d !== null).length >= STEADY.days), { text: "", kind: "all", trend, min, solid: true, sort: "change" }).slice(0, count);

export function filterRows(rows: MarketRow[], f: MarketFilter, followed: FollowedItem[] = []): MarketRow[] {
  const words = f.text.toLowerCase().split(/\s+/).filter(Boolean);
  const kept = rows.filter(
    (r) =>
      (f.kind === "all" || (f.kind === "followed" ? followed.some((x) => isSame(x, r)) : (f.kind === "unique") === !!r.base)) &&
      (f.trend === "all" || (r.change !== undefined && (f.trend === "up" ? r.change >= MOVE : r.change <= -MOVE))) &&
      r.exalted >= (f.min || 0) &&
      !(f.solid && r.shaky) &&
      words.every((w) => `${r.name} ${r.base}`.toLowerCase().includes(w)),
  );
  const change = (r: MarketRow) => (r.change === undefined ? 0 : f.trend === "down" ? -r.change : r.change);
  const by: Record<MarketSort, (a: MarketRow, b: MarketRow) => number> = {
    price: (a, b) => b.exalted - a.exalted,
    change: (a, b) => change(b) - change(a),
    // Listings and volume don't compare: each kind by its own, uniques after what is traded.
    activity: (a, b) => (b.volume ?? -1) - (a.volume ?? -1) || (b.listings ?? 0) - (a.listings ?? 0),
    name: (a, b) => a.name.localeCompare(b.name),
  };
  return kept.sort((a, b) => by[f.sort](a, b) || a.name.localeCompare(b.name));
}

/** A line of 60 × 20 through the days known, or "" with fewer than two. */
export function sparkline(days: (number | null)[]): string {
  const points = days.map((v, i) => ({ i, v })).filter((p): p is { i: number; v: number } => p.v !== null && Number.isFinite(p.v));
  if (points.length < 2) return "";
  const lo = Math.min(...points.map((p) => p.v));
  const span = Math.max(...points.map((p) => p.v)) - lo || 1;
  return points.map((p, k) => `${k ? "L" : "M"}${((p.i / Math.max(days.length - 1, 1)) * 60).toFixed(1)} ${(18 - ((p.v - lo) / span) * 16).toFixed(1)}`).join(" ");
}

export const percent = (v: number) => `${v > 0 ? "+" : ""}${writeNumber(v, Math.abs(v) >= 100 ? 0 : 1)}%`;
export const tone = (v: number | undefined) => (v === undefined ? "" : v >= MOVE ? "good" : v <= -MOVE ? "bad" : "dim");

/** "1.2 div" from one divine up, "35 ex" under it. */
export function shortPrice(exalted: number, divine: number | undefined, format: (v: number) => string): string {
  if (!Number.isFinite(exalted) || exalted <= 0) return "";
  return divine && exalted >= divine ? `${format(exalted / divine)} div` : `${format(exalted)} ex`;
}
