// The prices the user saw in the game's currency exchange, read off the screen at their key press. Kept where every
// window of Garimpo finds them: the overlay reads them, the craft page counts with them.
import { reactive } from "vue";
import type { ExchangeSeen } from "../ground/exchange-read";
import { CURRENCY, type PriceUnit } from "../market/poe-ninja";

/** Of one of the thing. */
export interface SeenPrice { unit: PriceUnit; price: number; at: number }
/** What it costs to who buys it, and gives to who sells it. */
export interface SeenItem { buy?: SeenPrice; sell?: SeenPrice }

const unitOf = (name: string) => (Object.keys(CURRENCY) as PriceUnit[]).find((unit) => CURRENCY[unit] === name);

/** Longer ago, the price is another. */
export const LASTS = 30 * 60_000;
const KEPT = "garimpo.exchangeSeen";

export const seen = reactive({ league: "", items: {} as Record<string, SeenItem> });

const isPrice = (one: unknown): one is SeenPrice => {
  const { unit, price, at } = (one ?? {}) as Partial<SeenPrice>;
  return !!unit && unit in CURRENCY && typeof price === "number" && price > 0 && Number.isFinite(price) && typeof at === "number";
};
/** What another window, or an earlier start, has kept. */
export function readSeen(kept: string | null): void {
  let read: { league?: unknown; items?: Record<string, SeenItem> } = {};
  try { read = JSON.parse(kept ?? "{}") ?? {}; } catch { /* Damaged: there is nothing. */ }
  const items = Object.entries(read.items ?? {}).map(([name, one]) => [name, { ...(isPrice(one?.buy) && { buy: one.buy }), ...(isPrice(one?.sell) && { sell: one.sell }) }]);
  Object.assign(seen, { league: String(read.league ?? ""), items: Object.fromEntries(items) });
}
readSeen(localStorage.getItem(KEPT));
// The overlay read another.
window.addEventListener("storage", ({ key, newValue }) => { if (key === KEPT) readSeen(newValue); });

/** What the exchange says of a thing, in one of the currencies. Undefined: it is of two things, or of two currencies. */
export function priceSeen({ want, have, ratio: [wanted, given] }: ExchangeSeen, at: number): { name: string; side: "buy" | "sell"; price: SeenPrice } | undefined {
  const [paidWith, paidIn] = [unitOf(have), unitOf(want)];
  if (!paidWith === !paidIn) return undefined;
  return paidWith ? { name: want, side: "buy", price: { unit: paidWith, price: given / wanted, at } } : { name: have, side: "sell", price: { unit: paidIn!, price: wanted / given, at } };
}
export function keepSeen(league: string, found: NonNullable<ReturnType<typeof priceSeen>>): void {
  readSeen(localStorage.getItem(KEPT));
  const items = seen.league === league ? seen.items : {};
  Object.assign(seen, { league, items: { ...items, [found.name]: { ...items[found.name], [found.side]: found.price } } });
  localStorage.setItem(KEPT, JSON.stringify(seen));
}
/** Not one that is old by now. */
export function lastSeen(league: string | undefined, name: string, side: "buy" | "sell", now: number): SeenPrice | undefined {
  const price = seen.league === league ? seen.items[name]?.[side] : undefined;
  return price && now - price.at < LASTS ? price : undefined;
}
