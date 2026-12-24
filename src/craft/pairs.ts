// What a thing is traded for in each currency. The game's exchange has a price for each, often far apart: a
// profit there is on paper only when it is less than that. So a recipe is judged currency by currency.
import type { PriceUnit } from "../market/poe-ninja";
import exchangeGold from "../data/exchange-gold.json";
import { QUIET, type Idea } from "./ideas";
import type { Part } from "./recipes";

/** As poe.ninja answers for one item. */
export interface PairsAnswer {
  pairs?: { id: string; rate: number; volumePrimaryValue?: number; history?: { timestamp: string; rate: number }[] }[];
  core?: { rates?: Record<string, number>; primary?: string };
}
export interface Pair {
  unit: PriceUnit;
  /** Of that currency, for one of the thing. */
  rate: number;
  /** One of that currency, in Exalted Orbs. */
  worth: number;
  /** Traded for that currency, in Exalted Orbs. */
  volume: number;
  /** The newest first. */
  days: { day: string; rate: number }[];
}

const UNITS: readonly string[] = ["exalted", "chaos", "divine"];
const isRate = (rate: unknown): rate is number => typeof rate === "number" && Number.isFinite(rate) && rate > 0;

export function readPairs({ pairs = [], core }: PairsAnswer): Pair[] {
  const per = (unit: string) => (unit === core?.primary ? 1 : core?.rates?.[unit]);
  const exalted = per("exalted");
  if (!exalted) return [];
  return pairs.flatMap(({ id, rate, volumePrimaryValue = 0, history = [] }) => {
    const unit = per(id);
    if (!UNITS.includes(id) || !unit || !isRate(rate)) return [];
    const days = history.filter((day) => isRate(day.rate)).map((day) => ({ day: day.timestamp, rate: day.rate }));
    return [{ unit: id as PriceUnit, rate, worth: exalted / unit, volume: volumePrimaryValue * exalted, days }];
  });
}

/** A recipe bought and sold for one currency. */
export interface Way {
  unit: PriceUnit;
  /** Of one of each thing used, in that currency, and of the result. */
  buy: number[];
  sell: number;
  /** In %. */
  margin: number;
  /** In Exalted Orbs, as all below. */
  cost: number;
  sale: number;
  volume: number;
  /** Of the last days known, how many it would have paid. */
  paid: number;
  days: number;
  /** What the exchange takes to buy the things and sell the result. */
  gold?: number;
}
/** "thin": it pays on paper, but by less than what buying and selling take, or not in every currency. */
export type Verdict = "pays" | "thin" | "loses";
export interface CheckedIdea extends Idea {
  /** The most traded first. The idea's own amounts are those of the first. */
  ways: Way[];
  verdict: Verdict;
}

/** In %. The prices are averages of what was traded: to buy at once costs more, to sell at once gives less. */
export const SPREAD = 5;
/** A currency in which less than this part of the thing is traded has a price of a few trades. */
const PART = 0.05;
const WEEK = 7;

const busy = (pairs: Pair[]) => {
  const all = pairs.reduce((sum, { volume }) => sum + volume, 0);
  return pairs.filter(({ volume }) => volume >= Math.max(QUIET, all * PART));
};
const marginOf = (cost: number, sale: number) => (sale / cost - 1) * 100;

const PRICED = new Map(Object.entries(exchangeGold.gold as Record<string, number>));
const CURRENCY: Record<PriceUnit, string> = { exalted: "Exalted Orb", chaos: "Chaos Orb", divine: "Divine Orb" };
/** The exchange takes gold for what is received: the things when buying, the currency when selling. */
export function goldFor(parts: Part[], sell: number, unit: PriceUnit): number | undefined {
  const all = [...parts, { name: CURRENCY[unit], count: sell }].map(({ name, count }) => (PRICED.get(name) ?? NaN) * count);
  const gold = all.reduce((sum, one) => sum + one, 0);
  return Number.isFinite(gold) ? gold : undefined;
}

/** Undefined: it can't be bought and sold for the same currency. `pairsOf`: by name. */
export function check(idea: Idea, pairsOf: (name: string) => Pair[]): CheckedIdea | undefined {
  const bought = idea.parts.map(({ name }) => busy(pairsOf(name)));
  const costOf = (rates: number[]) => rates.reduce((sum, rate, place) => sum + rate * idea.parts[place]!.count, 0);
  const ways = busy(pairsOf(idea.to)).flatMap((result): Way[] => {
    const { unit, worth } = result;
    const parts = bought.flatMap((pairs) => pairs.find((pair) => pair.unit === unit) ?? []);
    if (parts.length < bought.length) return [];
    const buy = parts.map(({ rate }) => rate), cost = costOf(buy);
    const before = parts.map(({ days }) => new Map(days.map(({ day, rate }) => [day, rate])));
    const days = result.days.filter(({ day }) => before.every((rates) => rates.has(day))).slice(0, WEEK);
    const paid = days.filter(({ day, rate }) => marginOf(costOf(before.map((rates) => rates.get(day)!)), rate) >= SPREAD).length;
    return [{
      unit, buy, sell: result.rate, margin: marginOf(cost, result.rate), cost: cost * worth, sale: result.rate * worth,
      volume: Math.min(result.volume, ...parts.map(({ volume }) => volume)), paid, days: days.length, gold: goldFor(idea.parts, result.rate, unit),
    }];
  }).sort((a, b) => b.volume - a.volume);
  const [best] = ways;
  if (!best) return undefined;
  const verdict = best.margin <= 0 ? "loses" : ways.every(({ margin }) => margin >= SPREAD) ? "pays" : "thin";
  const { cost, sale, margin, volume } = best;
  return { ...idea, cost, sale, profit: sale - cost, margin, volume, ways, verdict };
}

const ORDER: Verdict[] = ["pays", "thin", "loses"];
/** Those that pay first; then by how much money can go through. */
export const inOrderOfWorth = (ideas: CheckedIdea[]) =>
  [...ideas].sort((a, b) => ORDER.indexOf(a.verdict) - ORDER.indexOf(b.verdict) || b.margin * b.volume - a.margin * a.volume);
