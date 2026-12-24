// Craft profit: what a craft costs with today's prices, what its result sells for, and how both
// move. A craft's result is never certain: `attempts` is the user's own guess of the tries needed.
import type { Trend } from "../market/prices";

export type Unit = "exalted" | "chaos" | "divine";
export interface Amount { amount: number; unit: Unit }
/** `price`: of one, as the user sees it in the game; without it, the market's average. */
export interface Material { name: string; count: number; price?: Amount }
/** One reading of the result's price on the trade site, in Exalted Orbs. */
export interface Reading { at: number; low: number; typical: number; found: number }
export interface CraftProject {
  id: string;
  name: string;
  /** The item crafted on, bought once. */
  base: Amount;
  /** What one try uses. */
  materials: Material[];
  attempts: number;
  /** The result's price typed by the user; without it, the last reading's typical price. */
  sale?: Amount;
  /** The result, when the market has a price for it: that price, unless one is typed. */
  result?: string;
  /** The trade search of the result, and its name. */
  search?: { label: string; query: object };
  /** Oldest first. */
  history: Reading[];
}

/** Readings kept for each craft. */
export const HISTORY_MAX = 60;
/** The cheapest offers that make the typical price: one alone may be a mistake or a trap. */
const SAMPLE = 5;

export interface Market {
  /** Exalted Orbs of one of each item, by name. */
  value: (name: string) => number | undefined;
  trend: (name: string) => Trend | undefined;
  /** Exalted Orbs in a Divine Orb, and in a Chaos Orb. */
  divine?: number;
  chaos?: number;
}

export function inExalted(a: Amount | undefined, rates: Pick<Market, "divine" | "chaos">): number | undefined {
  if (!a || !Number.isFinite(a.amount) || a.amount < 0) return undefined;
  const rate = a.unit === "exalted" ? 1 : rates[a.unit];
  return rate && a.amount * rate;
}

export interface Profit {
  /** All in Exalted Orbs; undefined when a price is missing. */
  cost?: number;
  sale?: number;
  profit?: number;
  /** Profit over the cost, in %. */
  margin?: number;
  /** Materials without a price. */
  missing: string[];
  /** Cost of the materials against 7 days ago, in %. */
  costChange?: number;
  /** The result's typical price against the first reading of the last 7 days, in %. */
  saleChange?: number;
}

const WEEK = 7 * 24 * 60 * 60 * 1000;

export function profitOf(p: CraftProject, market: Market, now = Date.now()): Profit {
  const missing: string[] = [];
  let once = 0;
  let before = 0;
  let trended = p.materials.length > 0;
  for (const m of p.materials) {
    const each = m.price ? inExalted(m.price, market) : market.value(m.name);
    if (!each) {
      missing.push(m.name);
      continue;
    }
    once += each * m.count;
    const change = m.price ? undefined : market.trend(m.name)?.change;
    if (change === undefined || change <= -100) trended = false;
    else before += (each * m.count) / (1 + change / 100);
  }
  const base = inExalted(p.base, market);
  const attempts = Math.max(p.attempts || 1, 1);
  const cost = missing.length || base === undefined ? undefined : base + once * attempts;
  const last = p.history[p.history.length - 1];
  const sale = p.sale ? inExalted(p.sale, market) : p.result ? market.value(p.result) : last?.typical;
  const listed = p.result && !p.sale ? market.trend(p.result)?.change : undefined;
  const week = p.result ? [] : p.history.filter((r) => now - r.at <= WEEK);
  return {
    cost, sale, missing,
    ...(cost !== undefined && sale !== undefined ? { profit: sale - cost, ...(cost > 0 ? { margin: ((sale - cost) / cost) * 100 } : {}) } : {}),
    ...(trended && !missing.length && before > 0 ? { costChange: (once / before - 1) * 100 } : {}),
    ...(listed === undefined ? {} : { saleChange: listed }),
    ...(week.length > 1 && week[0]!.typical > 0 ? { saleChange: (week[week.length - 1]!.typical / week[0]!.typical - 1) * 100 } : {}),
  };
}

/** A reading from the cheapest offers, in Exalted Orbs; undefined with none priced. */
export function readingOf(offers: (number | undefined)[], found: number, at: number): Reading | undefined {
  const known = offers.filter((v): v is number => v !== undefined && Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  if (!known.length) return undefined;
  const sample = known.slice(0, SAMPLE);
  const middle = Math.floor(sample.length / 2);
  return { at, low: known[0]!, typical: sample.length % 2 ? sample[middle]! : (sample[middle - 1]! + sample[middle]!) / 2, found };
}

export const withReading = (p: CraftProject, r: Reading): CraftProject => ({ ...p, history: [...p.history, r].slice(-HISTORY_MAX) });

const isRaw = (x: unknown): x is Record<string, any> => typeof x === "object" && x !== null && !Array.isArray(x);
const number = (x: unknown, or: number) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : or);
const amount = (x: unknown): Amount | undefined => (isRaw(x) && typeof x.amount === "number" ? { amount: number(x.amount, 0), unit: x.unit === "divine" || x.unit === "chaos" ? x.unit : "exalted" } : undefined);

/** The crafts as stored: what can't be read is left out, never trusted. */
export function readProjects(text: string | null): CraftProject[] {
  let all: unknown;
  try {
    all = JSON.parse(text ?? "[]");
  } catch {
    return [];
  }
  return (Array.isArray(all) ? all : []).filter((x) => isRaw(x) && typeof x.id === "string" && typeof x.name === "string").map((x) => ({
    id: x.id, name: x.name,
    base: amount(x.base) ?? { amount: 0, unit: "exalted" },
    materials: (Array.isArray(x.materials) ? x.materials : []).filter((m: any) => isRaw(m) && typeof m.name === "string" && number(m.count, 0) > 0).map((m: any) => ({ name: m.name, count: m.count, ...(amount(m.price)?.amount ? { price: amount(m.price) } : {}) })),
    attempts: Math.max(number(x.attempts, 1), 1),
    ...(amount(x.sale) ? { sale: amount(x.sale) } : {}),
    ...(typeof x.result === "string" && x.result ? { result: x.result } : {}),
    ...(isRaw(x.search) && isRaw(x.search.query) ? { search: { label: String(x.search.label ?? ""), query: x.search.query } } : {}),
    history: (Array.isArray(x.history) ? x.history : []).filter((r: any) => isRaw(r) && [r.at, r.low, r.typical].every((v) => typeof v === "number" && Number.isFinite(v))).map((r: any) => ({ at: r.at, low: r.low, typical: r.typical, found: number(r.found, 0) })),
  }));
}
