// Which modifiers an item may still get: those its base takes, of its level, and in no group it already
// has one of.

import type { AffixKind, BaseDef, ModData, ModDef } from "../data/game-data";
import { once } from "../data/once";
import type { CopiedItem } from "./item";

export interface ModTier {
  /** 1 is the best. */
  tier: number;
  name: string;
  level: number;
  text: string;
  /** How likely it is, next to the others; undefined: not known. */
  weight?: number;
}
export interface ModFamily {
  type: string;
  kind: ModDef["kind"];
  /** Those the item's level allows, from the best. */
  tiers: ModTier[];
  allTiers: ModTier[];
  /** Only the abyssal bones give it. */
  abyssal?: boolean;
  lord?: string;
}
export interface PossibleMods {
  baseName: string;
  prefixes: ModFamily[];
  suffixes: ModFamily[];
}

// ---- Bases

const longestFirst = once((data) => Object.keys(data.bases).sort((a, b) => b.length - a.length));
/** A Magic item has the words of its modifiers around its base's name. */
export function findBaseName({ baseType }: CopiedItem, data: ModData): string | undefined {
  return data.bases[baseType] ? baseType : longestFirst(data).find((name) => baseType.includes(name));
}
const baseOf = (item: CopiedItem, data: ModData): BaseDef | undefined => data.bases[findBaseName(item, data) ?? ""];

/** Of the Trial of the Sekhemas: not gear, and nothing of what is said of gear holds for it. */
export const isRelic = (item: CopiedItem, data: ModData) => ["Relic", "Relics"].includes(item.itemClass) || baseOf(item, data)?.domain === "sanctum_relic";

/** What the base could have been, from the best: same class, same kind of defence. */
export function baseTiers(baseName: string, data: ModData): { name: string; base: BaseDef }[] {
  const own = data.bases[baseName];
  if (!own) return [];
  const defence = ({ tags }: BaseDef) => tags.find((tag) => tag.endsWith("_armour") || tag.endsWith("_shield"));
  const isForged = (name: string) => name.startsWith("Runeforged ") || name.startsWith("Runemastered ");
  const hasNumbers = ({ props }: BaseDef) => Object.keys(props).length > 0;
  return Object.entries(data.bases)
    .filter(([name, base]) => base.itemClass === own.itemClass && defence(base) === defence(own) && isForged(name) === isForged(baseName)
      // Those only some unique has come without numbers.
      && (hasNumbers(base) || !hasNumbers(own)))
    .map(([name, base]) => ({ name, base }))
    .sort((a, b) => b.base.level - a.base.level);
}

// ---- What a base takes

/** Those of the bones and of the Bloodmarks are for any domain. */
const ANYWHERE = ["desecrated", "conquerors"];
export function canSpawn({ domain, spawn }: ModDef, base: BaseDef): boolean {
  if (domain !== base.domain && !ANYWHERE.includes(domain)) return false;
  return (spawn.find(([tag]) => base.tags.includes(tag))?.[1] ?? 0) > 0;
}

type Family = ModDef[];
interface Pool {
  /** The best tier of each comes first. */
  usual: Family[];
  desecrated: Family[];
  bloodforged: Family[];
}
const families = (mods: ModDef[]): Family[] => {
  const all = new Map<string, Family>();
  for (const mod of mods) {
    const key = `${mod.kind} ${mod.type}`;
    all.set(key, [...(all.get(key) ?? []), mod]);
  }
  return [...all.values()].map((family) => family.sort((a, b) => b.level - a.level));
};
const pools = once(() => new Map<string, Pool>());
/** Two thousand modifiers to look at: once for each base. */
function poolOf(baseName: string, data: ModData): Pool {
  let pool = pools(data).get(baseName);
  if (!pool) {
    const base = data.bases[baseName];
    const taken = (mods: ModDef[] = []) => (base ? mods.filter((mod) => canSpawn(mod, base)) : []);
    const usual = taken(data.mods);
    pool = { usual: families(usual), desecrated: families([...usual, ...taken(data.desecrated)]), bloodforged: families(taken(data.bloodforged)) };
    pools(data).set(baseName, pool);
  }
  return pool;
}

// ---- How likely each is

/** poe2db has no weights for this base: those of other items stand for them. */
export function weightsEstimated(baseName: string, { weights }: ModData): boolean {
  const page = weights?.bases[baseName];
  return page !== undefined && !!weights?.estimated?.includes(page);
}
function weigh({ id }: ModDef, baseName: string, { weights }: ModData): number | undefined {
  const page = weights?.bases[baseName];
  if (!weights || !page) return undefined;
  const there = weights.pages[page]?.[id];
  // null: on this page, it isn't known.
  return (there === undefined ? weights.mods[id] : there) ?? undefined;
}
const tiersOf = (family: Family, weight: (mod: ModDef) => number | undefined): ModTier[] =>
  family.map((mod, place) => ({ tier: place + 1, name: mod.name, level: mod.level, text: mod.text, weight: weight(mod) }));

// ---- For an item

/** The tiers of each of its modifiers, where the data knows it. */
export function currentModTiers(item: CopiedItem, data: ModData): (ModTier[] | undefined)[] {
  const baseName = findBaseName(item, data);
  return item.mods.map(({ kind, name }) => {
    if (!baseName) return undefined;
    // Two families may have a modifier of one name: the one the data has first.
    const known = data.mods.find((mod) => mod.kind === kind && mod.name === name && canSpawn(mod, data.bases[baseName]!));
    const family = known && poolOf(baseName, data).usual.find((family) => family.includes(known));
    return family && tiersOf(family, (mod) => weigh(mod, baseName, data));
  });
}

export const possibleMods = (item: CopiedItem, data: ModData) => left(item, data, "usual");
/** With an abyssal bone. */
export const desecratedMods = (item: CopiedItem, data: ModData) => left(item, data, "desecrated");
/** With a Bloodmark. */
export const bloodforgedMods = (item: CopiedItem, data: ModData) => left(item, data, "bloodforged");

function left(item: CopiedItem, data: ModData, by: keyof Pool): PossibleMods | undefined {
  const baseName = findBaseName(item, data);
  if (!baseName) return undefined;
  const pool = poolOf(baseName, data);
  const has = ({ kind, name }: ModDef) => item.mods.some((mod) => mod.kind === kind && mod.name === name);
  const groups = new Set(pool.usual.flat().filter(has).flatMap((mod) => mod.groups));
  const on = (side: AffixKind) => {
    const free = pool[by].filter((family) => family[0]!.kind === side && !family.some((mod) => mod.groups.some((group) => groups.has(group))));
    return free.flatMap((family) => ofLevel(family, item.itemLevel ?? 100, (mod) => weigh(mod, baseName, data))).sort(byText);
  };
  return { baseName, prefixes: on("prefix"), suffixes: on("suffix") };
}

const byText = (a: ModFamily, b: ModFamily) => a.tiers[0]!.text.localeCompare(b.tiers[0]!.text);

/** None when even the worst tier asks for more. */
function ofLevel(family: Family, level: number, weight: (mod: ModDef) => number | undefined): ModFamily[] {
  const [{ type, kind, domain, lord }] = family as [ModDef];
  const allTiers = tiersOf(family, weight);
  // The bones' own ask for no level: in December 2026 the Well of Souls had one of level 65 for a
  // dagger of level 61.
  const abyssal = domain === "desecrated";
  const tiers = abyssal ? allTiers : allTiers.filter((tier) => tier.level <= level);
  return tiers.length ? [{ type, kind, tiers, allTiers, ...(abyssal && { abyssal }), ...(lord && { lord }) }] : [];
}

/** What the Vaal Orb may enchant this base with. */
export function corruptionFamilies(baseName: string, data: ModData): ModFamily[] {
  const base = data.bases[baseName];
  if (!base) return [];
  return families(data.corruptions.filter((mod) => canSpawn(mod, base))).flatMap((family) => ofLevel(family, Infinity, () => undefined)).sort(byText);
}
