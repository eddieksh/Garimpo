// How the user wants the trade site searched: Options, "Price check", and what they change in the panel.

import type { CopiedItem } from "../item/item";
import type { SaleType } from "../options/settings";

export type SearchRarity = "any" | "normal" | "magic" | "rare";
export type RarityFilter = "none" | "item";
export type UniqueTicks = "rolled" | "all" | "none";
export type StartTicks = "settings" | "all" | "none";

export interface TradeOptions {
  // What is searched.
  /** The same base, and not only the same kind of item. */
  sameBase: boolean;
  rarityFilter: RarityFilter;
  /** "any" is all but the uniques. Without one, `rarityFilter` says. */
  rarity?: SearchRarity;
  saleType: SaleType;
  /** How much of a value of the item is asked for, in %. */
  minPercent: number;
  minItemLevel?: number;
  /** For a character of this level. */
  maxRequiredLevel?: number;

  // What is ticked when the panel opens.
  startTicks: StartTicks;
  uniqueTicks: UniqueTicks;
  /** From this tier… */
  tickTierMin: number;
  /** …to this one. */
  tickTier: number;
  /** Where none is that good: so many of the item's best tiers. */
  bestTiers: number;

  // The offers.
  listings: number;
  /** "Name#1234": the user's own offers say nothing of the price. */
  account: string;
}

export const DEFAULT_TRADE_OPTIONS: TradeOptions = {
  sameBase: false, rarityFilter: "none", saleType: "securable", minPercent: 90,
  startTicks: "settings", uniqueTicks: "rolled", tickTierMin: 1, tickTier: 2, bestTiers: 2,
  listings: 20, account: "",
};

/** In the site's own words and order. */
export const SALE_TYPES: { id: SaleType; label: string }[] = [
  { id: "available", label: "Instant Buyout and In Person" },
  { id: "securable", label: "Instant Buyout" },
  { id: "onlineleague", label: "In Person (Online in League)" },
  { id: "online", label: "In Person (Online)" },
  { id: "any", label: "Any" },
];
/** A saved one may not exist any more. */
export const knownSaleType = (id: SaleType): SaleType => (SALE_TYPES.some((type) => type.id === id) ? id : DEFAULT_TRADE_OPTIONS.saleType);

const RARITIES: Record<string, SearchRarity> = { Normal: "normal", Magic: "magic", Rare: "rare" };
export const itemRarity = ({ rarity }: CopiedItem): SearchRarity => RARITIES[rarity] ?? "any";
export const startRarity = (item: CopiedItem, filter: RarityFilter | undefined): SearchRarity => (filter === "item" ? itemRarity(item) : "any");
