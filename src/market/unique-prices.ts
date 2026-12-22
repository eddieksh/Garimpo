// Unique items' prices as poe.ninja gives them, read into Exalted Orbs.
type Rates = { exalted?: number; divine?: number; chaos?: number };
/** With fewer copies on sale, one odd price makes the market. */
export const FEW_LISTINGS = 5;

export interface Unique {
  name: string;
  base: string;
  /** Exalted Orbs at the time it was read. */
  exalted: number;
  /** Change over 7 days, in %. */
  change: number;
  days: (number | null)[];
  listings: number;
  /** "unique-accessories/headhunter-heavy-belt" */
  page: string;
}
export interface UniqueSnapshot {
  league: string;
  fetchedAt: number;
  items: Unique[];
}
export interface Overview {
  core?: { primary?: string; rates?: Rates };
  lines?: { name: string; baseType: string; detailsId?: string; primaryValue: number; listingCount?: number; corrupted?: boolean; sparkLine?: { totalChange?: number; data?: (number | null)[] } }[];
}

/** Rates of an overview: how many Exalted Orbs its primary currency is worth. */
export function exaltedPerPrimary(core: Overview["core"]): number | undefined {
  if (core?.primary === "exalted") return 1;
  const rate = core?.rates?.exalted;
  return rate && Number.isFinite(rate) && rate > 0 ? rate : undefined;
}

export function readUniques(overview: Overview, page: string): Unique[] {
  const rate = exaltedPerPrimary(overview.core);
  if (!rate) return [];
  return (overview.lines ?? [])
    .filter((l) => l.name && l.baseType && Number.isFinite(l.primaryValue) && l.primaryValue > 0)
    .map((l) => ({
      name: l.name, base: l.baseType, exalted: l.primaryValue * rate, change: l.sparkLine?.totalChange ?? 0,
      days: l.sparkLine?.data ?? [], listings: l.listingCount ?? 0, page: `${page}/${l.detailsId ?? ""}`,
    }));
}

/** The market's price of a unique. Its base counts: the same name on a Runemastered base is another item. */
export const uniqueOf = (snapshot: UniqueSnapshot | null, name: string, base: string): Unique | undefined =>
  snapshot?.items.find((u) => u.name === name && u.base === base);
