// Craft ideas: the recipes whose result is certain, with what they cost and give at today's prices.
// Nothing here is a guess of odds: so many of a thing always make the same other one.
import type { Trend } from "../market/prices";
import { inOrder, type Recipe } from "./recipes";

export interface IdeaMarket {
  /** Exalted Orbs of one of each item, by name. */
  value: (name: string) => number | undefined;
  /** Traded in an hour, in Exalted Orbs. */
  volume: (name: string) => number | undefined;
  trend: (name: string) => Trend | undefined;
}
export interface Idea extends Recipe {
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
/** In %. Under it by the average prices, no currency makes a recipe pay: its prices aren't worth asking for. */
export const HOPELESS = -25;

/** By the average prices, to be checked currency by currency (pairs.ts). What has no price, or hardly moves, is left out. */
export function craftIdeas(names: string[], market: IdeaMarket): Idea[] {
  return inOrder(names).flatMap((recipe) => {
    const all = [...recipe.parts.map(({ name }) => name), recipe.to];
    const sale = market.value(recipe.to);
    const cost = recipe.parts.reduce((sum, { name, count }) => sum + (market.value(name) ?? NaN) * count, 0);
    const volume = Math.min(...all.map((name) => market.volume(name) ?? 0));
    if (!sale || !(cost > 0) || volume < QUIET) return [];
    const profit = sale - cost, margin = (profit / cost) * 100;
    return margin < HOPELESS ? [] : [{ ...recipe, cost, sale, profit, margin, volume, change: market.trend(recipe.to)?.change }];
  });
}
