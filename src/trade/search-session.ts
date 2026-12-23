// The full search form as the user left it: an item's stays while the overlay shows something else, and so does the
// one opened without an item.

import { reactive } from "vue";
import { modData } from "../data/mod-data";
import type { CopiedItem } from "../item/item";
import { marketName, type Offer } from "../market/exchange";
import { prices } from "../market/prices";
import { emptySearch, startFromItem, type AdvancedSearch, type ItemHints, type ItemStart } from "./advanced-search";
import { emptyExchange, type ExchangeSearch } from "./exchange-search";
import { DEFAULT_TRADE_OPTIONS, knownSaleType, type TradeOptions } from "./search-options";
import type { Found } from "./site-search";

export interface FoundOffers {
  total: number;
  offers: Offer[];
  shown: number;
  query: string;
  league: string;
}
export interface SearchSession {
  tab: "items" | "exchange";
  search: AdvancedSearch;
  exchange: ExchangeSearch;
  /** "": that of the options. */
  league: string;
  hints: ItemHints;
  /** The sections whose filters are seen. */
  open: string[];
  found?: Found;
  offers?: FoundOffers;
  /** The saved one it is, by name. */
  saved: string;
  /** As text: how the forms were before the user did anything. */
  untouched: { search: string; exchange: string };
  /** The price check's search it began as. */
  from: string;
}
export interface SessionStart {
  item: CopiedItem | null;
  start?: ItemStart | null;
  options?: Partial<TradeOptions>;
}

const copyOf = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const ofItems = new WeakMap<CopiedItem, SearchSession>();
const FIRST_SECTION = "type_filters";
let withoutItem: SearchSession | undefined;

const saleType = ({ options }: SessionStart) => knownSaleType(options?.saleType ?? DEFAULT_TRADE_OPTIONS.saleType);
/** Its name on the site's exchange, where what stacks is traded. */
export const exchangedAs = ({ item }: SessionStart) => (item ? marketName(item, modData, prices.snapshot?.values) : undefined);
function firstSearch(of: SessionStart): ItemStart {
  if (!of.item || exchangedAs(of)) return { search: emptySearch(saleType(of)), hints: {} };
  return of.start ?? startFromItem(of.item, modData, of.options);
}
/** The first section, and those with something in them. */
export const sectionsInUse = ({ filters }: AdvancedSearch) => [...new Set([FIRST_SECTION, ...Object.keys(filters).filter((id) => Object.keys(filters[id]!).length)])];

export function sessionOf(of: SessionStart): SearchSession {
  const { item, start } = of;
  const from = start ? JSON.stringify(start.search) : "";
  const before = item ? ofItems.get(item) : withoutItem;
  // Searched otherwise in the price check since: that is what is wanted now.
  if (before && (from === "" || from === before.from)) return before;

  const { search, hints } = copyOf(firstSearch(of));
  const exchange = emptyExchange(saleType(of));
  const name = exchangedAs(of);
  const id = name && modData.exchange?.[name];
  if (id) {
    exchange.want = [id];
    exchange.have = exchange.have.filter((other) => other !== id);
  }
  const session: SearchSession = reactive({
    tab: id ? "exchange" : "items", search, exchange, league: "", hints, open: sectionsInUse(search), saved: "", from,
    untouched: { search: JSON.stringify(search), exchange: JSON.stringify(exchange) },
  });
  if (item) ofItems.set(item, session);
  else withoutItem = session;
  return session;
}

/** `empty`: with nothing asked, and not as the item has it. */
export function restartSearch(session: SearchSession, of: SessionStart, empty: boolean) {
  const search = empty ? emptySearch(saleType(of)) : copyOf(firstSearch(of).search);
  Object.assign(session, { search, open: sectionsInUse(search), found: undefined, saved: "" });
  session.untouched.search = JSON.stringify(search);
}
export function restartExchange(session: SearchSession, of: SessionStart) {
  const exchange = emptyExchange(saleType(of));
  Object.assign(session, { exchange, offers: undefined, saved: "" });
  session.untouched.exchange = JSON.stringify(exchange);
}

/** What the user did, as text to compare. "": nothing. */
export function workIn({ search, exchange, league, untouched }: SearchSession): string {
  const [one, other] = [JSON.stringify(search), JSON.stringify(exchange)];
  return one === untouched.search && other === untouched.exchange ? "" : [one, other, league].join("\n");
}
