// The site's exchange of currency and of what else comes in stacks: what is paid with, and what is wanted.

import { CDN } from "../craft/currencies";
import { exchangeSearchUrl } from "../market/exchange";
import { DEFAULT_TRADE_OPTIONS } from "./search-options";
import { TRADE_DATA } from "./site-lists";

export interface ExchangeSearch {
  status: string;
  /** By the site's ids. */
  have: string[];
  want: string[];
  minimum?: number;
  /** The seller has as many as that. */
  fulfillable: boolean;
  account: string;
  /** One offer of each seller. */
  collapse: boolean;
}
export const emptyExchange = (status: string = DEFAULT_TRADE_OPTIONS.saleType): ExchangeSearch =>
  ({ status, have: ["exalted", "divine", "chaos"], want: [], fulfillable: false, account: "", collapse: false });

const items = new Map(TRADE_DATA.exchange.flatMap(({ entries }) => entries).map(([id, name, icon]) => [id, { name, icon }]));
export const knownExchange = (id: string) => items.has(id);
export const exchangeName = (id: string) => items.get(id)?.name ?? id;
export function exchangeIcon(id: string): string | undefined {
  const icon = items.get(id)?.icon;
  return icon ? CDN + icon : undefined;
}

function filters({ status, have, want, minimum, fulfillable, account, collapse }: ExchangeSearch): Record<string, unknown> {
  const seller = account.trim();
  return { status: { option: status }, have, want, ...(minimum && { minimum }), ...(fulfillable && { fulfillable }), ...(seller && { account: seller }), ...(collapse && { collapse }) };
}
export const buildExchangeQuery = (search: ExchangeSearch) => ({ query: filters(search), sort: { have: "asc" }, engine: "new" });
export const exchangeSiteUrl = (search: ExchangeSearch, league: string) => exchangeSearchUrl(filters(search), league);
