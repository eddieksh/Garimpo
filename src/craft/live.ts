// A recipe's prices as they are this minute: what the sellers of the trade site ask, for what it uses and for its
// result. poe.ninja's come once an hour; these are asked for again each minute, for the one recipe the user has open.
import { invoke } from "@tauri-apps/api/core";
import { exchangeOffers, exchangeQuery } from "../market/exchange";
import { readingOf } from "./profit";
import type { Recipe } from "./recipes";

/** The site allows few searches: this leaves most of them to the user. */
export const EVERY = 60_000;

export interface Live {
  at: number;
  /** In Exalted Orbs, of one of each thing used, and of the result. Typical of the cheapest sellers: one alone may be a bait. */
  buy: number[];
  sell: number;
  margin: number;
}

/** `rates`: Exalted Orbs of one of each currency. `idOf`: a thing's id on the site. Throws what went wrong. */
export async function askLive(recipe: Recipe, league: string, rates: Record<string, number>, idOf: (name: string) => string | undefined): Promise<Live | undefined> {
  const asked: number[] = [];
  for (const { name, count } of [...recipe.parts, { name: recipe.to, count: 1 }]) {
    const id = idOf(name);
    if (!id) return undefined;
    const answer = await invoke<Parameters<typeof exchangeOffers>[0] | null>("trade_exchange", { league, query: exchangeQuery(id, "securable") });
    // Who can't sell all that one recipe takes doesn't make its price; for the splinters, many together do.
    const offers = exchangeOffers(answer ?? {}).filter(({ item, stock }) => item === id && stock >= Math.min(count, 10));
    const price = readingOf(offers.map(({ price, currency }) => price * (rates[currency] ?? NaN)), offers.length, 0)?.typical;
    if (!price) return undefined;
    asked.push(price);
  }
  const sell = asked.pop()!;
  const cost = asked.reduce((sum, price, place) => sum + price * recipe.parts[place]!.count, 0);
  return { at: Date.now(), buy: asked, sell, margin: (sell / cost - 1) * 100 };
}
