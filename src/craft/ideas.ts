// Craft ideas: the recipes whose result is certain, with what they cost and give at today's prices.
// Nothing here is a guess of odds: so many of a thing always make the same other one.
import type { Trend } from "../market/prices";
import { inOrder } from "./recipes";

export interface IdeaMarket {
  /** Exalted Orbs of one of each item, by name. */
  value: (name: string) => number | undefined;
  /** Traded in an hour, in Exalted Orbs. */
  volume: (name: string) => number | undefined;
  trend: (name: string) => Trend | undefined;
}
export interface Idea {
  from: string;
  count: number;
  to: string;
  cost: number;
  sale: number;
  profit: number;
  /** Profit over the cost, in %. */
  margin: number;
  /** Of the one that moves less: that's what limits how many can be made. */
  volume: number;
  /** Of the result, over 7 days, in %. */
  change?: number;
}

/** Less is traded in an hour, in Exalted Orbs: the price is of a few trades, and may not be there to take. */
export const QUIET = 300;

/** What pays most first: a margin that much money can go through, not the best one on three trades a day. */
const worth = ({ margin, volume }: Idea) => margin * volume;
/** The most worth first. What has no price, or hardly moves, is left out. */
export function craftIdeas(names: string[], market: IdeaMarket): Idea[] {
  return inOrder(names).flatMap(({ from, count, to }) => {
    const each = market.value(from), sale = market.value(to);
    const volume = Math.min(market.volume(from) ?? 0, market.volume(to) ?? 0);
    if (!each || !sale || volume < QUIET) return [];
    const cost = each * count, profit = sale - cost;
    return [{ from, count, to, cost, sale, profit, margin: (profit / cost) * 100, volume, change: market.trend(to)?.change }];
  }).sort((a, b) => worth(b) - worth(a));
}
