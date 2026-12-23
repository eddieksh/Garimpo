// What mod-data.json holds. scripts/build-mod-data.mjs makes it from the game's files.

export type AffixKind = "prefix" | "suffix";

export interface ModData {
  source: string;
  version: string;
  generatedAt: string;
  bases: Record<string, BaseDef>;
  mods: ModDef[];
  /** By the Vaal Orb. */
  corruptions: ModDef[];
  /** By the abyssal bones, besides the usual ones. */
  desecrated: ModDef[];
  /** By the Bloodmarks. */
  bloodforged?: ModDef[];
  essences: EssenceDef[];
  /** What each omen does. */
  omens: Record<string, string>;
  /** The picture of an item, under the CDN's "/gen/image/". */
  icons: Record<string, string>;
  weights?: ModWeights;
  /** The trade site's numbers for each modifier's text. */
  trade?: Record<string, TradeStatIds>;
  /** Those of the relics, apart: some have the text of a gear modifier. */
  tradeRelics?: Record<string, string>;
  /** What the currency exchange calls each item. */
  exchange?: Record<string, string>;
  /** Bases the trade site knows. */
  tradeBases?: string[];
}

/** Something an item may have. Its better and worse versions, the tiers, have the same `type`. */
export interface ModDef {
  id: string;
  name: string;
  kind: AffixKind | "corrupted";
  type: string;
  /** An item has no two of one group. */
  groups: string[];
  /** What it is for: "item", "misc" (jewels), "area" (Waystones)… */
  domain: string;
  level: number;
  text: string;
  /** The first of these tags that a base has says how likely it is there; 0: never. */
  spawn: [tag: string, weight: number][];
  /** The Abyssal lord it is of. */
  lord?: string;
}

export interface BaseDef {
  itemClass: string;
  domain: string;
  tags: string[];
  /** Of the areas it starts dropping in. */
  level: number;
  props: BaseProps;
}
export interface BaseProps {
  armour?: number;
  evasion?: number;
  energyShield?: number;
  physical?: [min: number, max: number];
  attacksPerSecond?: number;
  /** In %. */
  critChance?: number;
}

/** An essence, an alloy or an emotion: each promises a modifier. */
export interface EssenceDef {
  name: string;
  category?: "essence" | "alloy" | "emotion";
  /** The first three make a Magic item Rare; the others change a Rare one. */
  tier: "lesser" | "normal" | "greater" | "perfect" | "corrupted";
  effect: string;
  targets: EssenceTarget[];
}
export interface EssenceTarget {
  classes: string[];
  /** Only these, of the classes: a Ruby may get what an Emerald doesn't. */
  bases?: string[];
  text: string;
  /** null: the game's files don't say. */
  kind: AffixKind | null;
  type: string | null;
}

/** Ids without what the site puts before them: "explicit.stat_", "implicit.stat_". */
export interface TradeStatIds {
  /** Explicit, on the item's own numbers (`el`) or not (`e`), and others with the same text (`ex`). */
  e?: string;
  el?: string;
  ex?: string[];
  /** Implicit, the same way. */
  i?: string;
  il?: string;
  /** A granted skill, whole. */
  s?: string;
}

/** How likely each modifier is, by poe2db: the game's files only tell whether it can be there. */
export interface ModWeights {
  source: string;
  fetchedAt: string;
  mods: Record<string, number>;
  /** Of each base, the page it is on, and what is different on that page; null: not known. */
  bases: Record<string, string>;
  pages: Record<string, Record<string, number | null>>;
  /** Pages that have none of their own: the usual ones are taken. */
  estimated?: string[];
}
