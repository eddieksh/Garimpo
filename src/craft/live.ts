// A recipe's prices as they are this minute: what the sellers of the trade site ask, against what the game's exchange
// has been paying. An ask isn't a sale: some ask three times what a thing is traded for, and nobody buys. So a thing
// counts at the cheaper of the two, to buy it as to sell it, and an ask far from the game's price doesn't count at all.
import { invoke } from "@tauri-apps/api/core";
import { exchangeOffers, exchangeQuery } from "../market/exchange";
import { readingOf } from "./profit";
import type { Recipe } from "./recipes";

/** The site allows few searches: this leaves most of them to the user. */
export const EVERY = 60_000;
/** Of the game's price: an ask further from it than this is a bait, or is never sold. */
const FAR = 0.25;

/** One of the things, in Exalted Orbs of one. */
export interface Seen {
  name: string;
  /** Typical of the cheapest sellers. Undefined: nobody sells it there. */
  site?: number;
  game: number;
  /** What counts. */
  price: number;
  isFar: boolean;
}
export interface Live {
  at: number;
  /** What the recipe uses, then its result. */
  seen: Seen[];
  cost: number;
  sale: number;
  margin: number;
}

export function weigh(name: string, site: number | undefined, game: number): Seen {
  const isFar = site !== undefined && Math.abs(site / game - 1) > FAR;
  return { name, site, game, price: site === undefined || isFar ? game : Math.min(site, game), isFar };
}

/**
 * `game`: what the exchange pays for each thing the recipe uses, and for its result, in Exalted Orbs. `rates`: Exalted
 * Orbs of one of each currency. `idOf`: a thing's id on the site. Throws what went wrong.
 */
export async function askLive(recipe: Recipe, game: number[], league: string, rates: Record<string, number>, idOf: (name: string) => string | undefined): Promise<Live> {
  const seen: Seen[] = [];
  for (const [place, { name, count }] of [...recipe.parts, { name: recipe.to, count: 1 }].entries()) {
    const id = idOf(name);
    let site: number | undefined;
    if (id) {
      const answer = await invoke<Parameters<typeof exchangeOffers>[0] | null>("trade_exchange", { league, query: exchangeQuery(id, "securable") });
      // Who can't sell all that one recipe takes doesn't make its price; for the splinters, many together do.
      const offers = exchangeOffers(answer ?? {}).filter(({ item, stock }) => item === id && stock >= Math.min(count, 10));
      site = readingOf(offers.map(({ price, currency }) => price * (rates[currency] ?? NaN)), offers.length, 0)?.typical || undefined;
    }
    seen.push(weigh(name, site, game[place]!));
  }
  const cost = recipe.parts.reduce((sum, { count }, place) => sum + seen[place]!.price * count, 0);
  const sale = seen[seen.length - 1]!.price;
  return { at: Date.now(), seen, cost, sale, margin: (sale / cost - 1) * 100 };
}
