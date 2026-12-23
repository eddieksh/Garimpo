// The crafting currencies, as the game describes them. What each does to an item is in
// currency-rules.ts.

import { modData } from "../data/mod-data";

/** Where the game keeps its pictures. */
export const CDN = "https://web.poecdn.com/gen/image/";
/** Those the data, made for what has no other source, leaves out. */
const ORBS: Record<string, string> = {
  "Orb of Transmutation": "WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lVcGdyYWRlVG9NYWdpYyIsInNjYWxlIjoxLCJyZWFsbSI6InBvZTIifV0/2f8e1ff9f8/CurrencyUpgradeToMagic.png",
  "Orb of Augmentation": "WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lBZGRNb2RUb01hZ2ljIiwic2NhbGUiOjEsInJlYWxtIjoicG9lMiJ9XQ/c8ad0ddc84/CurrencyAddModToMagic.png",
  "Regal Orb": "WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lVcGdyYWRlTWFnaWNUb1JhcmUiLCJzY2FsZSI6MSwicmVhbG0iOiJwb2UyIn1d/e8fb148e80/CurrencyUpgradeMagicToRare.png",
  "Orb of Alchemy": "WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lVcGdyYWRlVG9SYXJlIiwic2NhbGUiOjEsInJlYWxtIjoicG9lMiJ9XQ/9b80b44821/CurrencyUpgradeToRare.png",
  "Exalted Orb": "WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lBZGRNb2RUb1JhcmUiLCJzY2FsZSI6MSwicmVhbG0iOiJwb2UyIn1d/ad7c366789/CurrencyAddModToRare.png",
  "Chaos Orb": "WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lSZXJvbGxSYXJlIiwic2NhbGUiOjEsInJlYWxtIjoicG9lMiJ9XQ/c0ca392a78/CurrencyRerollRare.png",
  "Divine Orb": "WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lNb2RWYWx1ZXMiLCJzY2FsZSI6MSwicmVhbG0iOiJwb2UyIn1d/2986e220b3/CurrencyModValues.png",
  "Orb of Annulment": "WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQW5udWxsT3JiIiwic2NhbGUiOjEsInJlYWxtIjoicG9lMiJ9XQ/2daba8ccca/AnnullOrb.png",
  "Fracturing Orb": "WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvRnJhY3R1cmluZ09yYiIsInNjYWxlIjoxLCJyZWFsbSI6InBvZTIifV0/8b85ed1dc2/FracturingOrb.png",
  "Vaal Orb": "WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lWYWFsIiwic2NhbGUiOjEsInJlYWxtIjoicG9lMiJ9XQ/72bc84396c/CurrencyVaal.png",
  "Orb of Chance": "WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lVcGdyYWRlVG9VbmlxdWUiLCJzY2FsZSI6MSwicmVhbG0iOiJwb2UyIn1d/93c6cc8d5b/CurrencyUpgradeToUnique.png",
};
/** Of an item, by its name; `otherwise`: of a similar one, for a name too new for the data. */
export const iconByName = (name: string, otherwise = "Omen of Sinistral Exaltation") => CDN + (modData.icons[name] ?? ORBS[name] ?? modData.icons[otherwise] ?? "");

export type CurrencyId =
  | "transmute" | "aug" | "regal" | "alch" | "exalted" | "chaos" | "divine" | "annul" | "fracture" | "vaal" | "chance"
  | "essence" | "desecrate" | "reforge" | "alloy" | "emotion"
  | "whetstone" | "scrap" | "etcher" | "bauble";
export type Grade = "normal" | "greater" | "perfect" | "gnawed" | "preserved" | "ancient" | "upgrading" | "bloodmark";

export interface GradeDef {
  id: Grade;
  label: string;
  /** Adds modifiers of this level or more. */
  minLevel?: number;
  /** Works on items of this level or less. */
  maxItemLevel?: number;
  /** What the levels don't say. */
  tip?: string;
}
export interface CurrencyDef {
  id: CurrencyId;
  name: string;
  effect: string;
  icon: string;
  grades?: GradeDef[];
  /** The first grade, unless another is said here. */
  defaultGrade?: Grade;
}

/** An orb whose Greater and Perfect versions leave out modifiers under these levels. */
const orb = (greater: number, perfect: number): GradeDef[] => [
  { id: "normal", label: "Normal" },
  { id: "greater", label: "Greater", minLevel: greater },
  { id: "perfect", label: "Perfect", minLevel: perfect },
];
const BONES: GradeDef[] = [
  { id: "gnawed", label: "Gnawed", maxItemLevel: 64 },
  { id: "preserved", label: "Preserved" },
  { id: "ancient", label: "Ancient", minLevel: 40 },
];
const MARKS: GradeDef[] = [
  { id: "normal", label: "Forgemark" },
  { id: "greater", label: "Greater", minLevel: 35 },
  { id: "perfect", label: "Perfect", minLevel: 50 },
  { id: "upgrading", label: "Upgrading", maxItemLevel: 35, tip: "Upgrades the marked modifier by one tier instead of replacing it" },
  { id: "bloodmark", label: "Bloodmark", tip: "Replaces a suffix with an exclusive Bloodforged modifier (one per item)" },
];

/** In the order of the overlay's bar. `icon`: the item shown for a whole family. */
const LIST: [id: CurrencyId, name: string, effect: string, more?: { icon?: string; grades?: GradeDef[]; defaultGrade?: Grade }][] = [
  ["whetstone", "Blacksmith's Whetstone", "Improves the quality of a martial weapon"],
  ["scrap", "Armourer's Scrap", "Improves the quality of an armour"],
  ["etcher", "Arcanist's Etcher", "Improves the quality of a wand, staff or sceptre"],
  ["bauble", "Glassblower's Bauble", "Improves the quality of a flask"],
  ["alloy", "Alloys", "Replaces a random modifier on a Rare item with a guaranteed modifier", { icon: "Adaptive Alloy" }],
  ["emotion", "Liquid Emotions", "Replaces a random modifier on a Rare basic jewel with a guaranteed Crafted modifier", { icon: "Liquid Disgust" }],
  ["transmute", "Orb of Transmutation", "Upgrades a Normal item to a Magic item with 1 modifier", { grades: orb(44, 70) }],
  ["aug", "Orb of Augmentation", "Augments a Magic item with a new random modifier", { grades: orb(44, 70) }],
  ["regal", "Regal Orb", "Upgrades a Magic item to a Rare item, adding 1 modifier", { grades: orb(35, 50) }],
  ["alch", "Orb of Alchemy", "Upgrades a Normal item to a Rare item with 4 modifiers"],
  ["exalted", "Exalted Orb", "Augments a Rare item with a new random modifier", { grades: orb(35, 50) }],
  ["chaos", "Chaos Orb", "Removes a random modifier and augments a Rare item with a new random modifier", { grades: orb(35, 50) }],
  ["divine", "Divine Orb", "Randomises the numeric values of modifiers on an item"],
  ["annul", "Orb of Annulment", "Removes a random modifier from an item"],
  ["fracture", "Fracturing Orb", "Fractures a random modifier on a Rare item with at least 4 modifiers, locking it in place"],
  ["vaal", "Vaal Orb", "Modifies an item unpredictably and Corrupts it"],
  ["chance", "Orb of Chance", "Unpredictably either upgrades a Normal item to Unique rarity or destroys it"],
  ["essence", "Essences", "Magic to Rare with a guaranteed modifier, or Perfect/Corrupted: replace a modifier on a Rare", { icon: "Essence of Flames" }],
  ["desecrate", "Abyssal bones (Desecration)", "Adds an Unrevealed Desecrated modifier to a Rare item, revealed at the Well of Souls", { icon: "Preserved Jawbone", grades: BONES, defaultGrade: "preserved" }],
  ["reforge", "Reforging (Forgemarks, Bloodvials)", "Marks modifiers of your choice: the Reforging Bench turns the marks into new Fractured modifiers", { icon: "Crimson Iron", grades: MARKS }],
];
export const CURRENCIES: CurrencyDef[] = LIST.map(([id, name, effect, more = {}]) => ({ id, name, effect, ...more, icon: iconByName(more.icon ?? name) }));
/** All but the Orb of Chance: which uniques it can't give is said nowhere, so nothing true could be shown. */
export const AVAILABLE_CURRENCIES = CURRENCIES.filter(({ id }) => id !== "chance");
/** Shown until the user chooses, as in src-tauri/src/settings/model.rs: those that only add. */
export const BASIC_CURRENCIES: CurrencyId[] = ["transmute", "aug", "regal", "alch", "exalted"];

export const currencyById = (id: CurrencyId) => CURRENCIES.find((currency) => currency.id === id)!;
export const defaultGrade = ({ grades, defaultGrade }: CurrencyDef): Grade => defaultGrade ?? grades?.[0]?.id ?? "normal";

// ---- Which items: their classes, as the game's data names them

const ARMOUR = ["Body Armour", "Helmet", "Gloves", "Boots", "TowerShield", "Targe", "CrestShield", "Buckler", "Focus"];
const FLASKS = ["LifeFlask", "ManaFlask"];
/** Neither worn nor wielded, or not to be marked nor desecrated. */
const OTHERS = [...FLASKS, "UtilityFlask", "TowerAugmentation"];
export type ItemKind = "weapon" | "armour" | "belt" | "amulet" | "ring" | "jewel" | "map";
/** Quivers count as weapons, for the crafts that ask. */
export function kindOf(itemClass: string | undefined): ItemKind | undefined {
  if (!itemClass || OTHERS.includes(itemClass)) return undefined;
  if (ARMOUR.includes(itemClass)) return "armour";
  const own: Record<string, ItemKind> = { Belt: "belt", Amulet: "amulet", Ring: "ring", Jewel: "jewel", Map: "map" };
  return own[itemClass] ?? "weapon";
}

export const QUALITY_CLASSES: Partial<Record<CurrencyId, string[]>> = {
  whetstone: [
    "One Hand Sword", "Two Hand Sword", "One Hand Axe", "Two Hand Axe", "One Hand Mace", "Two Hand Mace", "Claw", "Dagger", "Spear", "Flail",
    "Warstaff", "Talisman", "Bow", "Crossbow", "TrapTool",
  ],
  scrap: ARMOUR,
  etcher: ["Wand", "Staff", "Sceptre"],
  bauble: FLASKS,
};

/** The bone that desecrates an item; `only`: the one grade there is of it. */
export function boneFor(itemClass: string | undefined): { name: string; only?: Grade } | undefined {
  switch (kindOf(itemClass)) {
    case "weapon": return { name: "Jawbone" };
    case "armour": return { name: "Rib" };
    case "belt": case "amulet": case "ring": return { name: "Collarbone" };
    case "jewel": return { name: "Cranium", only: "preserved" };
    case "map": return { name: "Vertebrae", only: "preserved" };
    default: return undefined;
  }
}

type Materials = Partial<Record<Grade, string[]>>;
// The upgrading ones changed names in patch 1.0.0c: Crimson Copper, Leather and Silver before.
const IRON: Materials = { normal: ["Crimson Iron"], greater: ["Sanguine Iron"], perfect: ["Sovereign Iron"], upgrading: ["Sanguar Resin"] };
const HIDE: Materials = { normal: ["Scarlet Hide"], greater: ["Incurable Hide"], perfect: ["Undying Hide"], upgrading: ["Sanguar Thread"] };
const GOLD: Materials = { normal: ["Vermilion Gold"], greater: ["Auric Gold"], perfect: ["Eternal Gold"], upgrading: ["Sanguar Oil"] };
/** What marks an item for the Reforging Bench. */
export const REFORGE_MATERIALS: Record<Exclude<ItemKind, "map">, Materials> = {
  weapon: { ...IRON, bloodmark: ["Bloodvial of Komaki"] },
  armour: { ...HIDE, bloodmark: ["Bloodvial of Eldra"] },
  belt: { ...HIDE, bloodmark: ["Bloodvial of Sevira"] },
  amulet: { ...GOLD, bloodmark: ["Bloodvial of Rithva", "Bloodvial of Sevira"] },
  ring: { ...GOLD, bloodmark: ["Bloodvial of Rithva"] },
  jewel: { normal: ["Raw Bloodstone"] },
};
export function reforgeMaterials(itemClass: string | undefined): Materials | undefined {
  const kind = kindOf(itemClass);
  return kind && kind !== "map" ? REFORGE_MATERIALS[kind] : undefined;
}
export function reforgeIcon(itemClass: string | undefined): string | undefined {
  const [material] = reforgeMaterials(itemClass)?.normal ?? [];
  return material && iconByName(material, "Crimson Iron");
}
/** The grades there are for this item. */
export function gradesFor({ id, grades }: CurrencyDef, itemClass: string | undefined): GradeDef[] | undefined {
  return id === "reforge" ? grades?.filter((grade) => reforgeMaterials(itemClass)?.[grade.id]) : grades;
}

// ---- Omens: each changes what the next currency of one kind does

/** Without their "Omen of ". */
export const OMENS_BY_CURRENCY: Partial<Record<CurrencyId, string[]>> = {
  regal: ["Sinistral Coronation", "Dextral Coronation", "Homogenising Coronation"],
  alch: ["Sinistral Alchemy", "Dextral Alchemy"],
  exalted: ["Sinistral Exaltation", "Dextral Exaltation", "Greater Exaltation", "Homogenising Exaltation", "Catalysing Exaltation"],
  chaos: ["Sinistral Erasure", "Dextral Erasure", "Whittling"],
  annul: ["Sinistral Annulment", "Dextral Annulment", "Greater Annulment", "Light"],
  divine: ["Sanctification", "the Blessed"],
  vaal: ["Corruption"],
  chance: ["Chance", "the Ancients"],
  essence: ["Sinistral Crystallisation", "Dextral Crystallisation"],
  alloy: ["Sinistral Crystallisation", "Dextral Crystallisation"],
  desecrate: ["Sinistral Necromancy", "Dextral Necromancy", "the Sovereign", "the Liege", "the Blackblooded", "Abyssal Echoes", "Putrefaction"],
};
/** Gone from the game since patches 0.3.0 and 0.4.0, but some players still have them. */
export const LEGACY_OMENS = new Set([
  "Sinistral Coronation", "Dextral Coronation", "Homogenising Coronation", "Sinistral Alchemy", "Dextral Alchemy", "Homogenising Exaltation",
  "Greater Annulment", "Corruption",
].map((name) => `Omen of ${name}`));
/** These promise a modifier of an Abyssal lord, on weapons and jewellery only. */
export const LORD_OMENS: Record<string, string> = { "Omen of the Sovereign": "Ulaman", "Omen of the Liege": "Amanamu", "Omen of the Blackblooded": "Kurgal" };
export const lordsReach = (itemClass: string | undefined) => ["Jawbone", "Collarbone"].includes(boneFor(itemClass)?.name ?? "");

export interface OmenDef { name: string; effect: string; icon: string }

/** Those worth offering: known to the game's data, still in the game unless `legacy`, able to work on the item. */
export function omensFor(id: CurrencyId, itemClass?: string, legacy = false): OmenDef[] {
  return (OMENS_BY_CURRENCY[id] ?? []).flatMap((short) => {
    const name = `Omen of ${short}`;
    const text = modData.omens[name];
    if (!text || (LEGACY_OMENS.has(name) && !legacy) || (LORD_OMENS[name] && itemClass && !lordsReach(itemClass))) return [];
    return [{ name, effect: text.replace(/^While this item is active in your inventory,? ?/, ""), icon: iconByName(name) }];
  });
}
