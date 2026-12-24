// What to type in the game's exchange, which only takes whole numbers: a price of 0.58 can't be paid for one, and
// rounding it for a few of a thing eats all the profit.
import type { PriceUnit } from "../market/prices";
import { goldFor } from "./pairs";
import type { Part } from "./recipes";

export interface Order {
  /** How many times the recipe is made. */
  times: number;
  /** So many of each thing, for so much. */
  buy: { name: string; count: number; pay: number }[];
  get: number;
  cost: number;
  profit: number;
  gold?: number;
}

/** More is a lot to click at the bench, and to sell. */
const MOST = 100;
/** Of the margin with no rounding: enough, not to ask for hundreds. */
const ENOUGH = 0.8;
const up = (amount: number) => Math.ceil(amount - 1e-9);

/** The fewest that keep most of the profit, all in one currency. `prices`: of one of each part. Undefined: it doesn't pay. */
export function wholeOrder(parts: Part[], prices: number[], sell: number, unit: PriceUnit): Order | undefined {
  const cost = parts.reduce((sum, { count }, place) => sum + count * prices[place]!, 0);
  const margin = sell / cost - 1;
  if (!(margin > 0)) return undefined;
  let best: Order | undefined;
  for (let times = 1; times <= MOST; times++) {
    // At least the price to buy, at most the price to sell: so that both are taken.
    const buy = parts.map(({ name, count }, place) => ({ name, count: count * times, pay: up(count * times * prices[place]!) }));
    const paid = buy.reduce((sum, { pay }) => sum + pay, 0), get = Math.floor(sell * times + 1e-9);
    const profit = get - paid;
    if (profit <= 0 || (best && profit / paid <= best.profit / best.cost)) continue;
    best = { times, buy, get, cost: paid, profit, gold: goldFor(buy, get, unit) };
    if (profit / paid >= margin * ENOUGH) break;
  }
  return best;
}
/** As the game writes it: "1.73 : 1". `price`: of one of what is wanted, or given, in the other. */
export const asRatio = (want: number, have: number) => (want >= have ? `${(want / have).toFixed(2)} : 1` : `1 : ${(have / want).toFixed(2)}`);
