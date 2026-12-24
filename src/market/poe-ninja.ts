// What poe.ninja says things that come in stacks are worth, in its public list of the game's economy.

/** Its lists, and what each is called in the addresses of its pages. prices.rs asks for these and no other. */
const PAGES: Record<string, string | undefined> = {
  Currency: "currency",
  Fragments: "fragments",
  Abyss: "abyssal-bones",
  UncutGems: "uncut-gems",
  LineageSupportGems: "lineage-support-gems",
  Essences: "essences",
  SoulCores: "soul-cores",
  Idols: "idols",
  Runes: "runes",
  Ritual: "omens",
  Expedition: "expedition",
  Delirium: "liquid-emotions",
  Breach: "breach-catalyst",
  Verisium: "verisium",
  // It has no page that is known.
  Forgemarks: undefined,
};
export const LISTS = Object.keys(PAGES);
/** Where poe.ninja has it, from what comes after the league in its page's address: "currency/divine-orb". */
export function placeOf(page: string | undefined): { category: string; id: string } | undefined {
  const [list, id] = page?.split("/") ?? [];
  const category = LISTS.find((name) => PAGES[name] === list);
  return list && id && category ? { category, id } : undefined;
}

/** One of its lists, as it answers. */
export interface Overview {
  items?: { id: string; name: string; detailsId?: string }[];
  lines?: {
    id: string;
    primaryValue: number;
    volumePrimaryValue?: number;
    sparkline?: { totalChange?: number; data?: (number | null)[] };
  }[];
}

export const PRICE_UNITS = [
  { id: "exalted", name: "Exalted Orb", short: "ex" },
  { id: "chaos", name: "Chaos Orb", short: "c" },
  { id: "divine", name: "Divine Orb", short: "div" },
] as const;
export type PriceUnit = (typeof PRICE_UNITS)[number]["id"];
export const CURRENCY: Record<PriceUnit, string> = { exalted: "Exalted Orb", chaos: "Chaos Orb", divine: "Divine Orb" };

/** Of the last seven days, in %. */
export interface Trend {
  change: number;
  /** Day by day, from the first. Null: nothing is known of it. */
  days: (number | null)[];
  /** Traded in an hour. */
  volume?: number;
}
/** All amounts are in the unit the league's prices are given in. */
export interface Snapshot {
  league: string;
  fetchedAt: number;
  /** By the thing's English name. */
  values: Record<string, number>;
  units: Partial<Record<PriceUnit, number>>;
  /** How many lists it is made of. */
  categories?: number;
  trends?: Record<string, Trend>;
  /** The league, in the addresses of the pages. */
  leagueUrl?: string;
  /** What comes after it: "currency/divine-orb". */
  pages?: Record<string, string>;
}

/** Made before Garimpo read all it reads now: it lacks something. */
export const isWhole = ({ categories, trends, pages }: Snapshot) => categories === LISTS.length && !!trends && !!pages;

/** `overviews`: one for each of LISTS. */
export function snapshotOf(league: string, overviews: Overview[], fetchedAt: number, leagueUrl?: string): Snapshot {
  const values: Snapshot["values"] = {}, trends: Record<string, Trend> = {}, pages: Record<string, string> = {};
  const byId = new Map<string, number>();
  overviews.forEach(({ items = [], lines = [] }, place) => {
    const page = PAGES[LISTS[place]!];
    const names = new Map(items.map(({ id, name }) => [id, name]));
    for (const { name, detailsId } of items) if (page && detailsId) pages[name] ??= `${page}/${detailsId}`;
    for (const { id, primaryValue: value, volumePrimaryValue: volume, sparkline } of lines) {
      if (!isPrice(value)) continue;
      if (!byId.has(id)) byId.set(id, value);
      const name = names.get(id);
      if (!name) continue;
      values[name] = value;
      if (sparkline) trends[name] = { change: sparkline.totalChange ?? 0, days: sparkline.data ?? [], volume };
    }
  });
  const units = Object.fromEntries(PRICE_UNITS.flatMap(({ id }) => (byId.has(id) ? [[id, byId.get(id)]] : [])));
  return { league, fetchedAt, values, units, categories: LISTS.length, trends, leagueUrl, pages };
}
export const isPrice = (value: number | undefined): value is number => Number.isFinite(value) && value! > 0;
