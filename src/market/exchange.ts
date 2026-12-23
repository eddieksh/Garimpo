// The trade site's exchange: where what comes in stacks (currency, essences, fragments, runes) is bought, by name.

import type { ModData } from "../data/game-data";
import type { CopiedItem } from "../item/item";

const NOT_SO_SOLD = ["Magic", "Rare", "Unique"];
/** What the item is sold as there. Undefined: it is sold as an item. */
export function marketName(item: CopiedItem, { exchange = {} }: Pick<ModData, "exchange">, prices: Record<string, number> = {}): string | undefined {
  if (item.gem || item.mods.length || NOT_SO_SOLD.includes(item.rarity)) return undefined;
  return [item.name, item.baseType].find((name) => name && (name in prices || exchange[name]));
}

/** What sellers are paid with. */
const PAID_WITH = ["exalted", "divine", "chaos"];
/** `saleType` of the price check: from their hideout at any time, or from who is playing. */
const sellersOf = (id: string, saleType?: string) => ({ status: { option: saleType === "securable" ? "securable" : "online" }, have: PAID_WITH, want: [id] });
/** To be sent to the site. */
export const exchangeQuery = (id: string, saleType?: string) => ({ query: sellersOf(id, saleType), sort: { have: "asc" }, engine: "new" });
/** The page of the site with that search. */
export const exchangeSearchUrl = (exchange: object, league: string) =>
  `https://www.pathofexile.com/trade2/exchange/poe2/${encodeURIComponent(league)}?q=${encodeURIComponent(JSON.stringify({ exchange }))}`;
export function exchangeUrl(name: string, { exchange = {} }: Pick<ModData, "exchange">, league: string, saleType?: string): string | undefined {
  const id = exchange[name];
  return id && exchangeSearchUrl(sellersOf(id, saleType), league);
}

export interface Offer {
  id: string;
  /** What is sold, by its id on the site. */
  item: string;
  /** Of one. */
  price: number;
  currency: string;
  /** So much for so many. */
  pay: number;
  get: number;
  stock: number;
  /** The character who sells it. */
  seller: string;
  account: string;
  indexed: string;
  /** What the site wants back to take the player there. Only with their login. */
  hideoutToken?: string;
}

type Json = Record<string, any>;
/** What the site answers, in its order. */
export function exchangeOffers({ result }: { result?: Json | Json[] }): Offer[] {
  return Object.values<Json | null>(result ?? {}).flatMap((entry) => {
    const { account, indexed = "", offers = [], hideout_token: token } = (entry?.listing ?? {}) as Json;
    const name: string = account?.name ?? "";
    const seller: string = account?.lastCharacterName ?? name;
    return (offers as (Json | null)[]).map((offer, place): Offer => {
      const { exchange, item } = offer ?? {};
      const [pay, get] = [Number(exchange?.amount) || 0, Number(item?.amount) || 1];
      return {
        id: `${entry!.id}-${place}`, item: item?.currency ?? "", price: pay / get, currency: exchange?.currency ?? "", pay, get, stock: Number(item?.stock) || 0,
        seller: seller.replace(/#\d+$/, ""), account: name, indexed: indexed ?? "", hideoutToken: token ?? item?.hideout_token,
      };
    });
  });
}

const isAbove = (value: number | undefined): value is number => Number.isFinite(value) && value! > 0;
const inOrder = <T extends number | string>(one: T, other: T) => (one === other ? 0 : one < other ? -1 : 1);
/**
 * The cheapest first, whatever is paid with. `rates`: what each currency is worth. Those that can't be compared come
 * last, each currency apart. It is the same order every time, whatever the site's was.
 */
export function sortOffers(offers: Offer[], rates: Record<string, number | undefined>): Offer[] {
  const costs = new Map(offers.map((offer) => {
    const rate = rates[offer.currency];
    return [offer, isAbove(offer.price) && isAbove(rate) ? offer.price * rate : Infinity];
  }));
  const priceOf = ({ price }: Offer) => (isAbove(price) ? price : Infinity);
  return [...offers].sort((one, other) =>
    inOrder(costs.get(one)!, costs.get(other)!) || inOrder(one.currency, other.currency) || inOrder(priceOf(one), priceOf(other)) || inOrder(one.id, other.id));
}
