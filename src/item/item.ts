// The item under the mouse, as Path of Exile 2 writes it on the clipboard.
//
// The text is a stack of blocks divided by dashes. The first block names the item; each of the
// others holds one kind of thing: properties, requirements, runes, modifiers, a state such as
// "Corrupted". So the reader works in two passes: FIELDS looks at every line alone for the facts
// that stand on one line, then each block is asked what it is made of (runes, enchantments,
// granted skills, or modifiers under their "{ … }" titles).

import kalguuran from "../data/kalguuran-skills.json";
import { readDamage, type WeaponDamage } from "./damage";

export type ModKind = "prefix" | "suffix" | "implicit" | "unique" | "other";

/** One modifier of the detailed copy (Ctrl + Alt + C). */
export interface ItemMod {
  kind: ModKind;
  /** What the title says before the kind: "Desecrated", "Fractured"… */
  qualifier?: string;
  name?: string;
  tier?: number;
  tags: string[];
  /** Its stats, one per line: a hybrid modifier has several. */
  lines: string[];
}

export interface Defences {
  armour?: number;
  evasion?: number;
  energyShield?: number;
}

export interface GemFacts {
  kind: "skill" | "support";
  level?: number;
  /** The level shown includes a bonus: it isn't the gem's own. */
  augmentedLevel?: boolean;
  supportSockets?: number;
  kalguuran?: boolean;
}

export interface CopiedItem {
  itemClass: string;
  rarity: string;
  /** Rare and unique items only: a magic item has its affixes around its base. */
  name?: string;
  /** The base; for a magic item, the whole line. */
  baseType: string;
  itemLevel?: number;
  requiredLevel?: number;
  quality?: number;
  /** What a catalyst's quality applies to, when it isn't ordinary quality. */
  qualityType?: string;
  /** How many sockets take a rune or a soul core. The copy doesn't say what is in them. */
  augmentSockets?: number;
  stackSize?: number;
  /** The seller's note: "~b/o 5 divine". */
  note?: string;
  corrupted: boolean;
  sanctified?: boolean;
  mirrored?: boolean;
  unidentified: boolean;
  unidentifiedTier?: number;
  /** The copy has the modifiers' titles, so their kind and tier are known. */
  isAdvancedCopy: boolean;
  /** The block under the name, as shown. */
  properties?: string[];
  defences?: Defences;
  weapon?: WeaponDamage;
  gem?: GemFacts;
  runes: string[];
  enchants: string[];
  grantedSkills?: string[];
  grantedSkillLevels?: { name: string; level: number }[];
  /** Passives given by the base itself; an anointed one is an enchantment. */
  allocations?: string[];
  mods: ItemMod[];
}

const DIVIDER = /^-{8}$/;
const META_GEM = "Place one or more Skill Gems into this Meta Gem";
const count = (text: string, letter: string) => text.split(letter).length - 1;
const whole = (text: string) => Number(text.replace(/\D/g, ""));

/** Facts that stand alone on a line. The first group is the value. */
const FIELDS: [RegExp, (item: CopiedItem, found: RegExpExecArray) => void][] = [
  [/^Item Level: (\d+)/, (i, [, n]) => (i.itemLevel = +n!)],
  [/^Requires: Level (\d+)/, (i, [, n]) => (i.requiredLevel = +n!)],
  [/^Quality: \+(\d+)%/, (i, [, n]) => (i.quality = +n!)],
  [/^Quality \(([^)]+)\): \+(\d+)%/, (i, [, type, n]) => { i.qualityType = type; i.quality = +n!; }],
  [/^Stack Size: ([\d\s.,]+)\//, (i, [, n]) => (i.stackSize = whole(n!))],
  [/^Note: (~.+)/, (i, [, note]) => (i.note = note!.trim())],
  [/^Sockets:((?: S)*) ?$/, (i, [, s]) => (i.augmentSockets = count(s!, "S"))],
  [/^Sockets:((?: G)+) ?$/, (i, [, s]) => { if (i.gem) i.gem.supportSockets = count(s!, "G"); }],
  [/^Level: (\d+)(.*augmented)?/, (i, [, n, bonus]) => { 
    if (!i.gem) i.requiredLevel = +n!; // Under "Requirements:", one per line, as older copies have it.
    else { i.gem.level = +n!; if (bonus) i.gem.augmentedLevel = true; }
  }],
  [/^Armour: (\d+)/, (i, [, n]) => ((i.defences ??= {}).armour = +n!)],
  [/^Evasion Rating: (\d+)/, (i, [, n]) => ((i.defences ??= {}).evasion = +n!)],
  [/^Energy Shield: (\d+)/, (i, [, n]) => ((i.defences ??= {}).energyShield = +n!)],
  [/^Corrupted$/, (i) => (i.corrupted = true)],
  [/^Sanctified$/, (i) => (i.sanctified = true)],
  [/^Mirrored$/, (i) => (i.mirrored = true)],
  [/^Unidentified(?: \(Tier:? ?(\d+)\))?$/, (i, [, tier]) => { i.unidentified = true; if (tier) i.unidentifiedTier = +tier; }],
];

/** "{ Desecrated Prefix Modifier "Rotund" (Tier: 3) — Life }", taken apart from the outside in. */
function readTitle(line: string): ItemMod | undefined {
  if (!line.startsWith("{ ") || !line.endsWith(" }")) return undefined;
  const [title = "", tags] = line.slice(2, -2).split(/ [—–-] (?=[^"]*$)/);
  const kind = /(?:^|\s)(Prefix|Suffix|Implicit|Unique) Modifier(?=\s|$)/.exec(title);
  if (!kind) return undefined;
  const after = title.slice(kind.index + kind[0].length);
  const tier = /\((?:Tier|Rank): (\d+)\)/.exec(after)?.[1];
  return {
    kind: kind[1]!.toLowerCase() as ModKind,
    qualifier: title.slice(0, kind.index).trim() || undefined,
    name: /"([^"]+)"/.exec(after)?.[1],
    tier: tier ? +tier : undefined,
    tags: tags?.split(", ") ?? [],
    lines: [],
  };
}

function blocksOf(text: string): string[][] {
  const blocks: string[][] = [[]];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (DIVIDER.test(line)) blocks.push([]);
    else if (line) blocks[blocks.length - 1]!.push(line);
  }
  return blocks;
}

/** The lines ending with this mark, without it. */
const marked = (lines: string[], mark: string) => lines.filter((l) => l.endsWith(mark)).map((l) => l.slice(0, -mark.length));

/** What a block says that no single line does. */
function readBlock(block: string[], item: CopiedItem) {
  let open: ItemMod | undefined;
  const loose: string[] = [];
  for (const line of block) {
    const title = readTitle(line);
    if (title) item.mods.push((open = title));
    else (open?.lines ?? loose).push(line);
  }
  if (open) item.isAdvancedCopy = true;

  const passives = loose.filter((l) => l.startsWith("Allocates "));
  const own = passives.filter((l) => !l.endsWith(" (enchant)"));
  if (own.length) item.allocations = [...new Set([...(item.allocations ?? []), ...own])];
  // Beside a modifier, or in a block of enchantments only: other lines say "(enchant)" nowhere.
  const whollyEnchanted = !open && loose.every((l) => l.endsWith(" (enchant)"));
  item.enchants.push(...marked(whollyEnchanted ? loose : passives, " (enchant)"));
  if (open) return;

  if (loose.every((l) => l.endsWith(" (rune)"))) item.runes.push(...marked(loose, " (rune)"));
  for (const line of loose.filter((l) => l.startsWith("Grants Skill:"))) {
    (item.grantedSkills ??= []).push(line);
    const skill = /Level (\d+) (.+)$/.exec(line);
    if (skill) (item.grantedSkillLevels ??= []).push({ name: skill[2]!, level: +skill[1]! });
  }
}

/** The item in this text, or null when it isn't one. */
export function readItem(text: string): CopiedItem | null {
  const [head = [], ...body] = blocksOf(text);
  const labelled = (label: string) => head.find((l) => l.startsWith(label))?.slice(label.length).trim();
  const rarity = labelled("Rarity: ");
  // Meta gems are copied without their class.
  const itemClass = labelled("Item Class: ") ?? (rarity === "Gem" && body.some((b) => b.some((l) => l.startsWith(META_GEM))) ? "Skill Gems" : undefined);
  if (!rarity || !itemClass) return null;

  const names = head.filter((l) => !/^(?:Item Class|Rarity): /.test(l));
  const baseType = names[names.length - 1] ?? "";
  const item: CopiedItem = {
    itemClass, rarity, baseType,
    name: names.length > 1 ? names[0] : undefined,
    corrupted: false, unidentified: false, isAdvancedCopy: false,
    runes: [], enchants: [], mods: [],
  };
  if (itemClass === "Support Gems") item.gem = { kind: "support" };
  if (itemClass === "Skill Gems") item.gem = kalguuran.skills.includes(baseType) ? { kind: "skill", kalguuran: true } : { kind: "skill" };

  for (const block of body) {
    if (!block.length) continue;
    for (const line of block) for (const [shape, keep] of FIELDS) {
      const found = shape.exec(line);
      if (found) keep(item, found);
    }
    readBlock(block, item);
  }
  const properties = body[0];
  if (properties?.length && !properties.some((l) => l.startsWith("{ "))) item.properties = properties;
  item.weapon = readDamage(properties ?? []);
  return item;
}

/** Copied with Ctrl + C: it has modifiers, but nothing says of which kind or tier. */
export const lacksDetails = (item: CopiedItem) => item.rarity !== "Normal" && !item.unidentified && !item.isAdvancedCopy;

export const isDesecrated = (mod: ItemMod) => /Desecrated/.test(mod.qualifier ?? "") || mod.lines.some((l) => /unrevealed|desecrated/i.test(l));

/** No currency makes these rare. (An Atlas passive can, for tablets.) */
const NEVER_RARE = new Set(["Flask", "Charm", "Tablet", "Relic"]);
export const canBeRare = (item: CopiedItem) => !NEVER_RARE.has((item.itemClass.split(" ").pop() ?? "").replace(/s$/, ""));

/** How many prefixes, and as many suffixes, the item's rarity allows. */
export function affixLimit(item: CopiedItem): number {
  if (item.rarity === "Magic") return 1;
  if (item.rarity !== "Rare") return 0;
  return /Jewels?$/.test(item.itemClass) ? 2 : 3;
}

export interface AffixRoom {
  prefixes: { used: number; max: number };
  suffixes: { used: number; max: number };
}
export function affixRoom(item: CopiedItem): AffixRoom {
  const side = (kind: ModKind) => ({ used: item.mods.filter((m) => m.kind === kind).length, max: affixLimit(item) });
  return { prefixes: side("prefix"), suffixes: side("suffix") };
}
