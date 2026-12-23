// The offers the trade site answers with, as Garimpo shows them, and the few things asked of the site about them.

type Json = Record<string, any>;

export interface Listing {
  id: string;
  /** Without one: the seller asks for no price. */
  amount?: number;
  currency: string;
  /** What the seller wrote: "~b/o 5 divine". */
  note?: string;
  /** Shown, without the number the account's name ends in. */
  seller: string;
  account: string;
  /** It can be bought in the seller's hideout, without them. */
  instant?: boolean;
  /** What the site wants back to take the player there. Only with their login. */
  hideoutToken?: string;
  indexed: string;
  ilvl?: number;
  corrupted?: boolean;
  item?: ListingItem;
}

/** `instant`: every offer of the search was. The site doesn't say it of each one. */
export function toListing({ id, listing = {}, item }: Json, instant?: boolean): Listing {
  const { price, account, indexed, hideout_token: hideoutToken } = listing ?? {};
  const priced = hasListingPrice({ listing });
  const name = account?.name ?? "";
  return {
    id,
    amount: priced ? price.amount : undefined,
    currency: priced ? price.currency : "",
    ...(typeof item?.note === "string" && { note: item.note }),
    seller: withoutNumber(name),
    account: name,
    instant, hideoutToken,
    indexed: indexed ?? "",
    ilvl: item?.ilvl,
    corrupted: item?.corrupted,
    item: listingItem(item),
  };
}
const withoutNumber = (account: string) => account.replace(/#\d+$/, "");

export function hasListingPrice(answer: Json | null | undefined): boolean {
  const { amount, currency } = answer?.listing?.price ?? {};
  return Number.isFinite(amount) && amount > 0 && typeof currency === "string" && currency.trim() !== "";
}

/** `own` as the user wrote it in the options, with its number or without. */
export function isOwnAccount(account: string, own = ""): boolean {
  const [theirs, mine] = [account.toLowerCase(), own.trim().toLowerCase()];
  return mine !== "" && (mine.includes("#") ? theirs : withoutNumber(theirs)) === mine;
}

// ---- The item in it

export interface ListingLine {
  text: string;
  /** "P6": the sixth of a prefix. */
  tier?: string;
}
const PARTS = ["enchant", "rune", "implicit", "fractured", "explicit", "desecrated", "crafted"] as const;
export interface ListingSection {
  kind: (typeof PARTS)[number];
  lines: ListingLine[];
}
export interface ListingItem {
  name: string;
  base: string;
  ilvl?: number;
  corrupted: boolean;
  properties: string[];
  sections: ListingSection[];
}

/** The site writes some words as links: "[Physical]", "[Evasion|Evasion Rating]". */
export const plainText = (text: string) => text.replace(/\[(?:[^\]|]*\|)?([^\]]*)\]/g, "$1");
const list = (value: unknown): any[] => (Array.isArray(value) ? value : []);

export function listingItem(item: Json | null | undefined): ListingItem | undefined {
  if (typeof item !== "object" || !item) return undefined;
  const word = (value: unknown) => plainText(String(value || ""));
  return {
    name: word(item.name),
    base: word(item.typeLine || item.baseType),
    ilvl: typeof item.ilvl === "number" ? item.ilvl : undefined,
    corrupted: item.corrupted === true,
    properties: list(item.properties).map(property).filter(Boolean),
    sections: PARTS.map((kind) => ({ kind, lines: list(item[`${kind}Mods`]).flatMap(modifier) })).filter(({ lines }) => lines.length),
  };
}
function property(shown: Json | null): string {
  const { name, values } = shown ?? {};
  const said = plainText(String(name ?? ""));
  const those = list(values).map((value) => String(value?.[0] ?? ""));
  // Some have the places of their values in the name: "Requires {0} or {1}".
  if (/\{\d\}/.test(said)) return said.replace(/\{(\d+)\}/g, (_, place) => those[place] ?? "");
  return said && [said, those.join(", ")].filter(Boolean).join(": ");
}
/** Its text alone, or with what is known of it. */
function modifier(mod: string | Json | null): ListingLine[] {
  const text = typeof mod === "string" ? mod : mod?.description;
  if (typeof text !== "string") return [];
  const tier = typeof mod === "string" ? undefined : mod?.mods?.[0]?.tier;
  return plainText(text).split("\n").map((line, place) => (tier && place === 0 ? { text: line, tier } : { text: line }));
}

// ---- Asking

/** The currencies the site can keep a search to. The first is either of the two. */
export const SEARCH_PRICE_CURRENCIES = ["exalted_divine", "exalted", "chaos", "divine", "regal", "vaal", "alch", "aug", "transmute", "annul", "mirror"];
export const withPriceCurrency = (search: Json, currency: string): Json =>
  SEARCH_PRICE_CURRENCIES.includes(currency) ? withTradeFilter(search, "price", { option: currency }) : search;
/** The site has no page for one offer: all of its seller's that the search finds. */
export const sellerQuery = (search: Json, account: string): Json => withTradeFilter(search, "account", { input: account });

function withTradeFilter(search: Json, id: string, value: object): Json {
  const { filters = {}, ...query } = search.query ?? {};
  const asked = { ...filters.trade_filters?.filters, [id]: value };
  return { ...search, query: { ...query, filters: { ...filters, trade_filters: { ...filters.trade_filters, filters: asked } } } };
}

/** Of a search as it was sent: were all its offers instant? */
export function instantBuyoutFromSearch(sent: string): true | undefined {
  try {
    return JSON.parse(sent).query.status.option === "securable" || undefined;
  } catch {
    return undefined;
  }
}

/** The site gives ten offers at a time, and only so many requests. */
const MOST_FETCHES = 3;
export async function fetchBoundedBatches(wantsMore: () => boolean, fetchTen: () => Promise<void>): Promise<void> {
  for (let done = 0; done < MOST_FETCHES && wantsMore(); done++) await fetchTen();
}
