// The item being crafted, and what is worked out once about it for all the methods.

import runeforging from "../data/runeforging.json";
import { affixLimit, lacksDetails, type CopiedItem } from "../item/item";
import {
  bloodforgedMods, canSpawn, corruptionFamilies, currentModTiers, desecratedMods, findBaseName, isRelic, possibleMods, type ModData, type PossibleMods,
} from "../item/possible-mods";
import type { CurrencyContext } from "./currency-rules";
import type { ModSide } from "./methods";
import type { UtilityAssumptions } from "./utility-crafting";

export interface CraftContext {
  item: CopiedItem;
  data: ModData;
  baseName?: string;
  itemClass?: string;
  /** What can still roll on it. */
  possible?: PossibleMods;
  currency: CurrencyContext;
  assumptions: UtilityAssumptions;
  /** Nothing can be crafted on it, and why. */
  blocked?: string;
  /** The copy leaves out what the affix methods need: they can't be simulated. */
  unsure?: string;
}

/** A modifier a simulated step left: its family is known, and `change` says what happened to it. */
export type SimulatedMod = CopiedItem["mods"][number] & { family?: string; change?: string };

/** Tells src/i18n/i18n-sources.test.ts that this text goes through t(). */
const say = (text: string) => text;

export function craftContext(item: CopiedItem, data: ModData, omens: string[] = [], assumptions: UtilityAssumptions = {}): CraftContext {
  const relic = isRelic(item, data);
  const baseName = findBaseName(item, data);
  const itemClass = relic || !baseName ? undefined : data.bases[baseName]?.itemClass;
  const free = <T extends PossibleMods | undefined>(mods: T) => withoutTaken(mods, item, data);
  const possible = relic ? undefined : free(possibleMods(item, data));
  return {
    item, data, baseName, itemClass, possible, assumptions,
    blocked: relic ? say("Crafting isn't shown for relics.")
      : isMaterial(item) ? say("This is a material, not an item to craft. Copy a piece of gear, a jewel, a flask, a Waystone, a tablet or a skill gem.")
      : undefined,
    unsure: whatIsMissing(item),
    currency: {
      omens,
      itemClass,
      essences: data.essences,
      desecrated: free(desecratedMods(item, data)),
      bloodforged: free(bloodforgedMods(item, data)),
      corruptions: possible ? corruptionFamilies(possible.baseName, data) : [],
      fresh: item.rarity === "Magic" && !relic ? possibleMods({ ...item, mods: [] }, data) : undefined,
      modLevels: currentModTiers(item, data).map((tiers, place) => tiers?.find(({ name }) => name === item.mods[place]!.name)?.level),
    },
  };
}

/** Two kinds of material can themselves be worked on: Soul Cores, and the ores the anvil takes. */
function isMaterial({ rarity, baseType }: CopiedItem): boolean {
  if (rarity !== "Currency" || baseType.startsWith("Soul Core of ")) return false;
  return !runeforging.recipes.some(({ oreInput, input }) => oreInput && input === baseType);
}

function whatIsMissing(item: CopiedItem): string | undefined {
  if (item.unidentified && item.rarity !== "Normal") return say("This item is unidentified: identify it and copy it again to simulate its modifiers.");
  if (!item.gem && (item.rarity === "Magic" || item.rarity === "Rare") && lacksDetails(item))
    return say("This copy doesn't say which modifiers are prefixes or suffixes, so their crafts can't be simulated.");
  return undefined;
}

/** How many more the item can take on a side once Rare; undefined: it can't be told. */
export function freeSlots({ item, blocked, unsure }: CraftContext, side: ModSide): number | undefined {
  if (blocked || unsure || side === "unknown" || (item.rarity !== "Magic" && item.rarity !== "Rare")) return undefined;
  const used = item.mods.filter(({ kind }) => kind === side).length;
  return Math.max(0, affixLimit({ ...item, rarity: "Rare" }) - used);
}

// ---- Families: an item never has two modifiers of one group

const everyMod = (data: ModData) => [...data.mods, ...data.desecrated, ...(data.bloodforged ?? [])];

const groupsOf = new WeakMap<ModData, Map<string, Set<string>>>();
/** The groups of each family; its own name is one. */
function groups(data: ModData): Map<string, Set<string>> {
  let all = groupsOf.get(data);
  if (!all) {
    all = new Map();
    for (const mod of everyMod(data)) all.set(mod.type, new Set([mod.type, ...(all.get(mod.type) ?? []), ...mod.groups]));
    groupsOf.set(data, all);
  }
  return all;
}
/** Not both on one item. */
export function familiesClash(one: string, other: string, data: ModData): boolean {
  if (one === other) return true;
  const [ones, others] = [one, other].map((family) => groups(data).get(family) ?? new Set([family]));
  return [...ones!].some((group) => others!.has(group));
}

/** Of each prefix and suffix, where the game's data tells. */
export function modFamilies(item: CopiedItem, data: ModData): (string | undefined)[] {
  const base = data.bases[findBaseName(item, data) ?? ""];
  const named = new Map<string, string>();
  if (base) for (const mod of everyMod(data)) if (canSpawn(mod, base) && !named.has(`${mod.kind} ${mod.name}`)) named.set(`${mod.kind} ${mod.name}`, mod.type);
  return (item.mods as SimulatedMod[]).map(({ kind, name, family }) => (kind === "prefix" || kind === "suffix" ? (family ?? named.get(`${kind} ${name}`)) : undefined));
}

/** Less what the simulated modifiers leave no room for. The copied ones, possible-mods.ts already counts. */
function withoutTaken<T extends PossibleMods | undefined>(mods: T, item: CopiedItem, data: ModData): T {
  const taken = (item.mods as SimulatedMod[]).flatMap(({ family }) => family ?? []);
  if (!mods || !taken.length) return mods;
  const left = (families: PossibleMods["prefixes"]) => families.filter(({ type }) => !taken.some((family) => familiesClash(family, type, data)));
  return { ...mods, prefixes: left(mods.prefixes), suffixes: left(mods.suffixes) };
}
