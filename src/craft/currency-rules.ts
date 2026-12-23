// What a currency can do to an item: the modifiers it may add, those it may take away and at what odds,
// or why it can't be used. One function for each currency, below; nothing is done to the item.

import { affixLimit, canBeRare, isDesecrated, type CopiedItem } from "../item/item";
import type { AffixKind, EssenceDef } from "../data/game-data";
import type { ModFamily, ModTier, PossibleMods } from "../item/pools";
import {
  QUALITY_CLASSES, LORD_OMENS, boneFor, currencyById, iconByName, kindOf, lordsReach, reforgeMaterials,
  type CurrencyId, type Grade, type GradeDef,
} from "./currencies";

export interface CurrencyOutcome {
  /** It can't be used, and why. */
  error?: string;
  /** What it may add; null: nothing on that side. */
  prefixes: ModFamily[] | null;
  suffixes: ModFamily[] | null;
  /** The lowest level a modifier it adds may have. */
  minLevel: number;
  note?: string;
  /** What it does, when it isn't to add a modifier. */
  info?: string;
  /** The Vaal Orb's enchantments. */
  enchants?: ModFamily[];
  /** Those for this item, each with the modifier it promises. */
  essences?: EssenceOption[];
  bone?: { name: string; icon: string };
  materials?: { name: string; icon: string }[];
  /** It takes something away to add its own. */
  destructive?: boolean;
  /** What may go: places in item.mods, how it is chosen, the odds of each (0 to 1). */
  removable?: number[];
  removal?: string;
  removeChance?: number;
  /** What may be fractured, and the odds of each. */
  fracturable?: number[];
  fractureChance?: number;
}
export interface EssenceOption {
  name: string;
  category?: "essence" | "alloy" | "emotion";
  icon: string;
  tier: EssenceDef["tier"];
  text: string;
  kind: AffixKind | null;
}
/** What some currencies ask besides the item. */
export interface CurrencyContext {
  itemClass?: string;
  /** The active ones, by their full names. */
  omens?: string[];
  essences?: EssenceDef[];
  /** What may roll on the item once it has nothing left. */
  fresh?: PossibleMods;
  desecrated?: PossibleMods;
  bloodforged?: PossibleMods;
  corruptions?: ModFamily[];
  /** Of each modifier of the item, where it is known. */
  modLevels?: (number | undefined)[];
}

type Side = "prefix" | "suffix";
type Outcome = Partial<CurrencyOutcome>;

/** Leaves out the tiers under this level, and the families left with none. */
export function filterByLevel(families: ModFamily[], minLevel: number): ModFamily[] {
  if (!minLevel) return families;
  return families.flatMap((family) => {
    const tiers = family.tiers.filter(({ level }) => level >= minLevel);
    return tiers.length ? [{ ...family, tiers }] : [];
  });
}

/** Thrown by a rule that doesn't allow the currency. */
class Refused extends Error {}
function refuse(why: string): never {
  throw new Refused(why);
}

const odds = (among: number) => `${Math.round(1000 / among) / 10}%`;
const some = (side?: Side) => (side ? `${side} modifiers` : "modifiers");

/** An item, and a currency about to be used on it. */
class Use {
  readonly grade: GradeDef | undefined;
  readonly minLevel: number;
  /** Shown even when the currency is refused. */
  shown: Outcome = {};
  constructor(readonly item: CopiedItem, readonly possible: PossibleMods, readonly id: CurrencyId, grade: Grade, readonly context: CurrencyContext) {
    this.grade = currencyById(id).grades?.find((g) => g.id === grade);
    this.minLevel = this.grade?.minLevel ?? 0;
  }

  omen(short: string) {
    return !!this.context.omens?.includes(`Omen of ${short}`);
  }
  /** The side a pair of omens keeps to: Sinistral, prefixes; Dextral, suffixes. */
  sideOf(short: string): Side | undefined {
    const [prefixes, suffixes] = [this.omen(`Sinistral ${short}`), this.omen(`Dextral ${short}`)];
    if (prefixes && suffixes) refuse("What two opposite omens do together isn't known: choose one of them.");
    return prefixes ? "prefix" : suffixes ? "suffix" : undefined;
  }
  needs(...rarities: CopiedItem["rarity"][]) {
    if (!rarities.includes(this.item.rarity)) refuse(`Needs a ${rarities.join(" or ")} item.`);
  }
  needsRareable() {
    if (!canBeRare(this.item)) refuse("Flasks, charms and tablets can't be made Rare.");
  }
  needsLevel() {
    const max = this.grade?.maxItemLevel;
    if (max && (this.item.itemLevel ?? 0) > max) refuse(`Only on items of level ${max} or less.`);
  }

  used(side: Side) {
    return this.item.mods.filter((mod) => mod.kind === side).length;
  }
  /** As many of each as this once the item is Rare. */
  get limit() {
    return affixLimit({ ...this.item, rarity: "Rare" });
  }
  get isFractured() {
    return this.item.mods.some((mod) => mod.kind && isAffix(mod) && mod.qualifier?.includes("Fractured"));
  }
  /** Those that may go, by their places. A fractured one never does. */
  loose(which: (mod: CopiedItem["mods"][number]) => boolean = () => true) {
    return this.item.mods.flatMap((mod, place) => (isAffix(mod) && !mod.qualifier?.includes("Fractured") && which(mod) ? [place] : []));
  }
  looseOn(side: Side | undefined) {
    const places = this.loose((mod) => !side || mod.kind === side);
    if (!places.length) refuse(side ? `No ${side} modifier to remove.` : "No modifier to remove.");
    return places;
  }

  /** The modifiers it can add on these sides. */
  adds(sides: { prefix: boolean; suffix: boolean }, from = this.possible): Outcome {
    const prefixes = sides.prefix ? filterByLevel(from.prefixes, this.minLevel) : null;
    const suffixes = sides.suffix ? filterByLevel(from.suffixes, this.minLevel) : null;
    if (this.minLevel && !prefixes?.length && !suffixes?.length) refuse(`No modifier of level ${this.minLevel}+ can roll on this item.`);
    return { prefixes, suffixes };
  }
}

const isAffix = (mod: CopiedItem["mods"][number]) => mod.kind === "prefix" || mod.kind === "suffix";

/** One of these goes, or two, at random. */
function oneOf(places: number[], what: string, two = false): Outcome {
  const count = places.length;
  return {
    removable: places,
    removeChance: Math.min(1, (two ? 2 : 1) / count),
    removal: two ? `Removes two of your ${count} ${what} at random.` : `Removes one of your ${count} ${what} at random (${odds(count)} each).`,
  };
}

/** Omen of Whittling: the lowest level goes. One whose level isn't known may be it. */
function lowestOf(places: number[], levels: (number | undefined)[] = []): Outcome {
  const known = places.map((place) => levels[place]).filter((level) => level !== undefined);
  if (!known.length) return { removable: places, removal: "Removes the lowest level modifier (Omen of Whittling): levels unknown here." };
  const lowest = Math.min(...known);
  const removable = places.filter((place) => (levels[place] ?? lowest) === lowest);
  const count = removable.length;
  return {
    removable,
    removeChance: 1 / count,
    removal: count === 1
      ? `Removes your lowest level modifier (level ${lowest}, Omen of Whittling).`
      : `Removes your lowest level modifier (Omen of Whittling): one of these ${count} at random (${odds(count)} each).`,
  };
}

function quality(use: Use): Outcome {
  if (!QUALITY_CLASSES[use.id]!.includes(use.context.itemClass ?? "")) refuse("This currency can't be used on this item.");
  if ((use.item.quality ?? 0) >= 20) refuse("Quality currency cannot raise this item above 20% quality.");
  return { info: "Improves quality up to 20%. The amount per use depends on the item level; it does not add or remove affixes." };
}

/** Essences, and what works as they do: alloys, and emotions on jewels. */
function essence(use: Use): Outcome {
  const { item, context, id } = use;
  const real = id === "essence";
  if (real) use.needs("Magic", "Rare");
  else use.needs("Rare");
  if (!real && item.mods.some((mod) => mod.qualifier?.includes("Crafted")))
    return { info: "A Crafted modifier is already present. This replacement is not modelled; check the game's crafting restrictions." };
  use.needsRareable();
  // Up to Greater, they are for Magic items; the others for Rare ones.
  const magic = item.rarity === "Magic";
  const essences = (context.essences ?? [])
    .filter(({ category = "essence", tier }) => category === id && ["lesser", "normal", "greater"].includes(tier) === magic)
    .flatMap(({ name, category, tier, targets }) => targets
      .filter(({ classes, bases }) => context.itemClass && classes.includes(context.itemClass) && (bases?.includes(use.possible.baseName) ?? true))
      .map(({ text, kind }): EssenceOption => ({ name, category, tier, text, kind, icon: iconByName(name) })));
  if (!essences.length) refuse(real ? `No ${magic ? "" : "Perfect or Corrupted "}essence applies to this item.` : "This currency can't be used on this item.");
  if (magic) return { info: "Turns the item Rare and adds the guaranteed modifier.", essences };
  const side = id === "emotion" ? undefined : use.sideOf("Crystallisation");
  const places = use.looseOn(side);
  const removal = real ? oneOf(places, some(side)) : { removable: places, removal: "Removes a random eligible non-Fractured modifier. Exact outcome probabilities are not available." };
  return { info: "Then adds the guaranteed modifier.", essences, destructive: true, ...removal };
}

function desecrate(use: Use): Outcome {
  use.needs("Rare");
  const { item, context } = use;
  const pool = context.desecrated;
  const waiting = item.mods.find((mod) => isDesecrated(mod) && mod.lines.some((line) => /Unrevealed|^Desecrated (Prefix|Suffix)$/i.test(line)));
  if (waiting && pool) {
    const side = (waiting.kind as Side | null) ?? (/prefix/i.test(waiting.lines.join()) ? "prefix" : "suffix");
    return {
      prefixes: side === "prefix" ? pool.prefixes : null,
      suffixes: side === "suffix" ? pool.suffixes : null,
      minLevel: 0,
      note: `Your Unrevealed Desecrated ${side} becomes one of these at the Well of Souls: you pick one of the options offered.`,
    };
  }
  if (item.mods.some(isDesecrated)) refuse("Items with a Desecrated modifier can't be desecrated again.");
  const bone = boneFor(context.itemClass);
  if (!bone || !pool || !(pool.prefixes.length + pool.suffixes.length)) return refuse("This item can't be desecrated.");
  if (bone.only && bone.only !== use.grade?.id) refuse(`Only the Preserved ${bone.name} exists for this item.`);
  use.needsLevel();
  const lord = Object.entries(LORD_OMENS).find(([omen]) => context.omens?.includes(omen))?.[1];
  if (lord && !lordsReach(context.itemClass)) refuse(`The ${lord} omen only works on weapons and jewellery.`);

  const full = use.used("prefix") + use.used("suffix") >= 2 * use.limit;
  const only = use.sideOf("Necromancy");
  const offered = (side: Side, families: ModFamily[]) =>
    (!only || only === side) && (full || use.used(side) < use.limit) ? filterByLevel(families, use.minLevel).filter((family) => !lord || family.lord === lord) : null;
  const prefixes = offered("prefix", pool.prefixes);
  const suffixes = offered("suffix", pool.suffixes);
  if (!prefixes?.length && !suffixes?.length) refuse("No desecrated modifier fits these options.");

  let removal: Outcome = {};
  const places = use.loose();
  if (use.omen("Putrefaction")) {
    removal = { removable: places, removal: "Omen of Putrefaction: replaces every modifier with up to 6 Unrevealed ones and corrupts the item." };
  } else if (full) {
    removal = { ...oneOf(places, ""), removal: `The item is full: removes one of your ${places.length} modifiers at random first (${odds(places.length)} each).` };
  }
  const name = `${use.grade?.label ?? ""} ${bone.name}`.trim();
  const note = ["Revealed at the Well of Souls: you pick one of the options offered (regular or Abyssal modifiers, marked ◆)."];
  if (use.omen("Abyssal Echoes")) note.push("Omen of Abyssal Echoes: you can reroll the options once.");
  if (lord) note.push(`Guaranteed ${lord} modifier (weapons and jewellery).`);
  return { prefixes, suffixes, note: note.join(" "), bone: { name, icon: iconByName(name) }, destructive: !!removal.removable, ...removal };
}

function reforge(use: Use): Outcome {
  const { item, context, grade } = use;
  const all = reforgeMaterials(context.itemClass);
  if (!all) return refuse("Reforging materials can't be used on this item.");
  const names = all[grade!.id];
  if (!names) return refuse("No such material for this item.");
  use.shown = { materials: names.map((name) => ({ name, icon: iconByName(name, "Crimson Iron") })) };
  use.needs("Magic", "Rare");
  if (use.isFractured) refuse("Items with a Fractured modifier can't be marked.");
  use.needsLevel();
  const bench = "Reforge the item at the Reforging Bench to reveal the marks.";
  const places = use.loose();

  if (grade!.id === "bloodmark") {
    const removable = use.loose((mod) => mod.kind === "suffix");
    if (!removable.length) refuse("No suffix to mark.");
    const suffixes = context.bloodforged?.suffixes ?? [];
    if (!suffixes.length) refuse((item.itemLevel ?? 0) < 65 ? "Bloodforged modifiers need an item of level 65 or more." : "No Bloodforged modifier can roll on this item.");
    const twoVials = "Both Bloodvials work on amulets: whether each has its own list isn't confirmed, so this is every Bloodforged modifier for amulets.";
    const note = ["Only one Bloodmark per item. Reforging turns it into one of these Bloodforged modifiers, Fractured.", bench, ...(kindOf(context.itemClass) === "amulet" ? [twoVials] : [])];
    return { suffixes, destructive: true, removable, removal: "Replaces a suffix of your choice with a Bloodmark.", note: note.join(" ") };
  }
  if (!places.length) refuse("No modifier to mark.");
  if (grade!.id === "upgrading") return { info: "Mark a modifier of your choice: reforging upgrades it by one tier instead of replacing it.", note: bench };
  const has = (side: Side) => places.some((place) => item.mods[place]!.kind === side);
  return {
    ...use.adds({ prefix: has("prefix"), suffix: has("suffix") }),
    destructive: true,
    removable: places,
    removal: "Replaces the modifiers you choose with Forgemarks: as many as you like.",
    note: `Reforging turns each Forgemark into a random Fractured modifier of the same kind (a prefix stays a prefix), from these. The marked modifier's family can come back too. ${bench}`,
  };
}

const RULES: Record<CurrencyId, (use: Use) => Outcome> = {
  whetstone: quality,
  scrap: quality,
  etcher: quality,
  bauble: quality,
  essence,
  alloy: essence,
  emotion: essence,
  desecrate,
  reforge,

  transmute(use) {
    use.needs("Normal");
    return use.adds({ prefix: true, suffix: true });
  },
  aug(use) {
    use.needs("Magic");
    const free = { prefix: !use.used("prefix"), suffix: !use.used("suffix") };
    if (!free.prefix && !free.suffix) refuse("No free affix: a Magic item has 1 prefix and 1 suffix at most.");
    return use.adds(free);
  },
  regal(use) {
    use.needs("Magic");
    use.needsRareable();
    const only = use.sideOf("Coronation");
    const note = use.omen("Homogenising Coronation") ? "Omen: adds a modifier of the same type as an existing one." : undefined;
    return { ...use.adds({ prefix: only !== "suffix" && use.used("prefix") < use.limit, suffix: only !== "prefix" && use.used("suffix") < use.limit }), note };
  },
  alch(use) {
    use.needs("Normal", "Magic");
    use.needsRareable();
    const most = use.sideOf("Alchemy");
    const note = most && `Omen: the item gets the maximum number of ${most === "prefix" ? "prefixes" : "suffixes"}.`;
    const both = { prefix: true, suffix: true };
    if (use.item.rarity === "Normal") return { ...use.adds(both), note };
    return { ...use.adds(both, use.context.fresh), note, destructive: true, removable: use.loose(), removal: "Removes all your modifiers: the item gets 4 new random ones." };
  },
  exalted(use) {
    use.needs("Rare");
    const only = use.sideOf("Exaltation");
    const room = (side: Side) => use.limit - use.used(side);
    const free = { prefix: only !== "suffix" && room("prefix") > 0, suffix: only !== "prefix" && room("suffix") > 0 };
    if (!free.prefix && !free.suffix)
      refuse(room("prefix") > 0 || room("suffix") > 0 ? "No free affix on the side the omens allow." : `No free affix: ${use.limit} prefixes and ${use.limit} suffixes at most.`);
    const note = [];
    if (use.omen("Greater Exaltation")) {
      const places = (free.prefix ? room("prefix") : 0) + (free.suffix ? room("suffix") : 0);
      note.push(places > 1 ? "Omen: adds two modifiers." : "Omen: adds two modifiers, but only one affix is free here: the second one may not fit.");
    }
    if (use.omen("Homogenising Exaltation")) note.push("Omen: adds a modifier of the same type as an existing one.");
    if (use.omen("Catalysing Exaltation")) note.push("Omen: catalyst quality is consumed to favour its modifier type.");
    return { ...use.adds(free), note: note.join(" ") || undefined };
  },
  chaos(use) {
    use.needs("Rare");
    const only = use.sideOf("Erasure");
    if (only && !use.used(only)) refuse(`No ${only} to remove.`);
    // A full side gets one more when it is the one that loses one.
    const may = (side: Side) => use.used(side) < use.limit || (use.used(side) > 0 && (!only || only === side));
    const places = use.loose((mod) => !only || mod.kind === only);
    return {
      ...use.adds({ prefix: may("prefix"), suffix: may("suffix") }),
      destructive: true,
      note: "The removed modifier's family can come back too.",
      ...(use.omen("Whittling") ? lowestOf(places, use.context.modLevels) : oneOf(places, some(only))),
    };
  },
  annul(use) {
    use.needs("Magic", "Rare");
    if (use.omen("Light")) {
      const places = use.loose(isDesecrated);
      if (!places.length) refuse("No Desecrated modifier to remove.");
      return oneOf(places, "Desecrated modifiers");
    }
    const only = use.sideOf("Annulment");
    return oneOf(use.looseOn(only), some(only), use.omen("Greater Annulment"));
  },
  divine(use) {
    if (use.item.rarity === "Normal" || !use.item.mods.length) refuse("No modifier to reroll.");
    if (use.omen("the Blessed")) return { info: "Rerolls only the values of the implicit modifiers." };
    if (use.omen("Sanctification") && use.item.rarity === "Rare") return { info: "Sanctifies the item: its modifier values are rerolled and then can't be changed again." };
    return { info: "Rerolls the value of every modifier within its tier range (the range in brackets). Tiers don't change." };
  },
  fracture(use) {
    use.needs("Rare");
    if (use.isFractured) refuse("Already fractured.");
    const fracturable = use.loose((mod) => !isDesecrated(mod));
    const count = fracturable.length;
    if (count < 4) refuse(`Needs at least 4 modifiers that can be fractured (this item has ${count}; Desecrated ones don't count).`);
    return { info: `Fractures one of your ${count} modifiers at random (${odds(count)} each).`, fracturable, fractureChance: 1 / count };
  },
  vaal(use) {
    const info = use.omen("Corruption")
      ? "Corrupts the item and always changes it (Omen of Corruption), then it can't be modified again."
      : "Corrupts the item: unpredictable, it may change it for better or worse, then it can't be modified again.";
    return { info, enchants: use.context.corruptions ?? [] };
  },
  chance(use) {
    use.needs("Normal");
    if (use.omen("the Ancients")) return { info: "Turns the item into a random Unique of the same item class." };
    return { info: use.omen("Chance") ? "Turns the item into a Unique of this base; the item is not destroyed." : "Turns the item into a Unique of this base, or destroys it." };
  },
};

export function applyCurrency(item: CopiedItem, possible: PossibleMods, id: CurrencyId, grade: Grade, context: CurrencyContext = {}): CurrencyOutcome {
  const use = new Use(item, possible, id, grade, context);
  const base = { prefixes: null, suffixes: null, minLevel: use.minLevel };
  try {
    if (item.corrupted) refuse("Corrupted items can't be modified.");
    if (item.sanctified) refuse("Sanctified items can't be modified.");
    if (item.mirrored) refuse("Mirrored items can't be modified.");
    const outcome = RULES[id](use);
    return { ...base, ...use.shown, ...outcome };
  } catch (refused) {
    if (!(refused instanceof Refused)) throw refused;
    return { ...base, ...use.shown, error: refused.message };
  }
}

// ---- Several currencies at once

export interface CombinedFamily extends ModFamily {
  /** Those that can add it, and the tiers each can give. */
  by: CurrencyId[];
  tiersBy: Partial<Record<CurrencyId, ModTier[]>>;
}
export interface CombinedOutcome {
  prefixes: CombinedFamily[] | null;
  suffixes: CombinedFamily[] | null;
}

/** All that at least one of these currencies can add. */
export function combineOutcomes(entries: { id: CurrencyId; outcome: CurrencyOutcome }[]): CombinedOutcome {
  const side = (name: "prefixes" | "suffixes") => {
    const able = entries.flatMap(({ id, outcome }) => (outcome.error || !outcome[name] ? [] : [{ id, families: outcome[name] }]));
    if (!able.length) return null;
    const all = new Map<string, CombinedFamily>();
    for (const { id, families } of able) {
      for (const family of families) {
        const known = all.get(family.type) ?? { ...family, tiers: [], by: [], tiersBy: {} };
        const tiers = new Map([...known.tiers, ...family.tiers].map((tier) => [tier.tier, tier]));
        all.set(family.type, {
          ...known,
          tiers: [...tiers.values()].sort((a, b) => a.tier - b.tier),
          by: [...known.by, id],
          tiersBy: { ...known.tiersBy, [id]: family.tiers },
        });
      }
    }
    return [...all.values()].sort((a, b) => a.tiers[0]!.text.localeCompare(b.tiers[0]!.text));
  };
  return { prefixes: side("prefixes"), suffixes: side("suffixes") };
}
