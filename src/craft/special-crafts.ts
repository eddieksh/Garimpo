// What isn't about prefixes and suffixes: quality, sockets, augments, gems, the anvil, and what is done to what is already
// corrupted. For each, whether it works on an item, and what it gives as far as that is known: where the game doesn't
// say, neither does Garimpo.

import kalguuran from "../data/kalguuran-skills.json";
import runeforging from "../data/runeforging.json";
import data from "../data/utility-crafting.json";
import type { CopiedItem } from "../item/item";
import { QUALITY_CLASSES } from "./currencies";

/** What the user says of the item where its copy doesn't. */
export interface Known {
  socketLimit?: number;
  emptySockets?: number;
  /** The item and the character can still have the augment. */
  augmentRestrictionsChecked?: boolean;
  /** The recipe, at the anvil. */
  benchUnlocked?: boolean;
}

export interface Material { name: string; count: number }
export type Gift =
  | { of: "quality"; to: number }
  | { of: "random quality"; from: number; to: number }
  | { of: "catalyst"; type: string; /** In place of another type's. */ replaces: boolean }
  | { of: "sockets"; to: number }
  | { of: "skills"; skills: { name: string; level: number }[] }
  | { of: "augment"; lines: string[] }
  | { of: "base"; base: string }
  | { of: "copy" };

export interface SpecialCraft {
  works: "yes" | "maybe" | "no";
  /** Why not. */
  reason?: string;
  /** What it does, a line each. */
  effect: string;
  /** What to know of it. */
  note?: string;
  /** For the simulation to go on from. Without it, what comes out isn't known. */
  gives?: Gift;
  /** Where it takes more than itself. */
  materials?: Material[];
}

interface Use { item: CopiedItem; itemClass?: string; name: string; known: Known; baseName: string }
type Rule = (use: Use) => SpecialCraft;

const say = (text: string) => text;
const no = (reason: string): SpecialCraft => ({ works: "no", reason, effect: "" });
const yes = (effect: string, more: Partial<SpecialCraft> = {}): SpecialCraft => ({ works: "yes", effect, ...more });
const maybe = (effect: string, note: string, more: Partial<SpecialCraft> = {}): SpecialCraft => ({ works: "maybe", effect, note, ...more });

const RANDOM = say("The result is random, and its chances aren't known.");
const WRONG_ITEM = say("It is for another type of item.");
const CORRUPTED = say("The item is Corrupted.");

// ---- Types of item

const [ARMOUR, MARTIAL, CASTER] = [QUALITY_CLASSES.scrap!, QUALITY_CLASSES.whetstone!, QUALITY_CLASSES.etcher!];
const WEAPONS = [...MARTIAL, ...CASTER];
const JEWELLERY = ["Ring", "Amulet", "Belt"];
const WITH_AUGMENTS = [...ARMOUR, ...WEAPONS, ...JEWELLERY, "Quiver"];
const WORN = [...WITH_AUGMENTS, "LifeFlask", "ManaFlask", "UtilityFlask"];
const SHIELDS = ["TowerShield", "Targe", "CrestShield"];

/** As the augments call them: "One Hand Maces" too, by its last letter. */
const CALLED: Record<string, string[]> = {
  "All Equipment": WITH_AUGMENTS, Armour: ARMOUR, Weapon: WEAPONS, "Martial Weapon": MARTIAL, "Caster Weapon": CASTER,
  Shields: [...SHIELDS, "Buckler"], "Other Shields": SHIELDS, "Parrying Shields": ["Buckler"], Foci: ["Focus"],
  Sword: ["One Hand Sword", "Two Hand Sword"], Staves: ["Staff"], Quarterstaff: ["Warstaff"], Quarterstaves: ["Warstaff"], Traps: ["TrapTool"],
};
export const classesOf = (label: string): string[] => label.split(/, | or /).flatMap((one) => CALLED[one] ?? [WITH_AUGMENTS.includes(one) ? one : one.replace(/s$/, "")]);

const isOf = (classes: string[], itemClass: string | undefined): itemClass is string => !!itemClass && classes.includes(itemClass);
const lines = ({ mods }: CopiedItem) => mods.flatMap((mod) => mod.lines);
const firstOf = (item: CopiedItem, pattern: RegExp) => lines(item).flatMap((line) => pattern.exec(line)?.[1] ?? []).map(Number);

// ---- Quality

const USUAL_QUALITY = 20;
export function maximumQuality(item: CopiedItem): number {
  const [exact] = firstOf(item, /^Maximum Quality is (\d+)%/);
  return exact ?? firstOf(item, /^\+(\d+)% to Maximum Quality/).reduce((most, more) => most + more, USUAL_QUALITY);
}

const PRISM = 5;
const prism: Rule = ({ item: { gem, corrupted, quality = 0 } }) => {
  if (gem?.kind !== "skill") return no(NOT_A_SKILL);
  if (corrupted) return no(CORRUPTED);
  if (quality >= USUAL_QUALITY) return no(say("Its quality can't go any higher."));
  const to = Math.min(USUAL_QUALITY, quality + PRISM);
  return yes(`Quality: ${quality}% → ${to}%`, { gives: { of: "quality", to } });
};

/** How far over the maximum an infuser goes. */
const BEYOND = 10;
const infuser = (classes: string[]): Rule => ({ item, itemClass }) => {
  if (item.corrupted) return no(CORRUPTED);
  if (!isOf(classes, itemClass)) return no(WRONG_ITEM);
  if (item.quality === undefined) return maybe(say("Raises the quality over its maximum. The item may become Corrupted."), say("The copy doesn't say its quality: it has to be at its maximum already."));
  const most = maximumQuality(item), to = most + BEYOND;
  if (item.quality < most) return no(say("Its quality has to be at its maximum first."));
  if (item.quality >= to) return no(say("Its quality can't go any higher."));
  return yes(`Quality: ${item.quality}% → ${to}% at most. The item may become Corrupted.`, { note: RANDOM, gives: { of: "random quality", from: item.quality + 1, to } });
};

/** "Attribute Modifiers" is what "attributes" gives. */
const kindOfQuality = (text: string) => text.toLowerCase().replace(/ modifiers?$/, "").replace(/s$/, "");
const catalyst = ({ refined, effect, tag }: (typeof data.catalysts)[number]): Rule => ({ item, itemClass }) => {
  if (item.corrupted) return no(CORRUPTED);
  if (!itemClass) return maybe(effect, say("The type of this item isn't known."));
  if (!isOf(refined ? ["Jewel"] : ["Ring", "Amulet"], itemClass)) return no(WRONG_ITEM);
  const isSame = kindOfQuality(item.qualityType ?? "") === kindOfQuality(tag);
  const most = maximumQuality(item);
  if (isSame && (item.quality ?? 0) >= most) return no(say("Its quality can't go any higher."));
  return yes(effect, { note: `Maximum quality: ${most}%. How much each one adds isn't known.`, gives: { of: "catalyst", type: tag, replaces: !!item.qualityType && !isSame } });
};

// ---- Gems and granted skills

const NOT_A_SKILL = say("It is for skill gems.");
const NO_LEVEL = say("The copy doesn't say its own level apart from what other things add.");
const supportSockets = (to: number): Rule => ({ item: { gem, corrupted } }) => {
  if (gem?.kind !== "skill") return no(NOT_A_SKILL);
  if (corrupted) return no(CORRUPTED);
  if (gem.supportSockets === undefined) return maybe(`Support sockets: ${to}`, say("The copy doesn't say how many it has."));
  if (gem.supportSockets >= to) return no(say("It has as many support sockets already."));
  return yes(`Support sockets: ${gem.supportSockets} → ${to}`, { gives: { of: "sockets", to } });
};

const thaumaturgic = (to: number): Rule => ({ item: { gem, corrupted, baseType } }) => {
  if (gem?.kind !== "skill" || !gem.kalguuran) return no(say("It is for Kalguuran skill gems."));
  if (corrupted) return no(CORRUPTED);
  if (gem.level === undefined || gem.augmentedLevel) return maybe(`${baseType}: level ${to}`, NO_LEVEL);
  if (gem.level >= to) return no(say("Its level is as high already."));
  return yes(`${baseType}: level ${gem.level} → ${to}`, { gives: { of: "skills", skills: [{ name: baseType, level: to }] } });
};

const MOST_LEVEL = 20;
const perfectFlux: Rule = ({ item: { gem, corrupted, grantedSkillLevels: skills } }) => {
  if (gem) return no(say("It is for equipment that grants a skill, not for a gem."));
  if (corrupted) return no(CORRUPTED);
  const effect = say("The skills the item grants go to level 20.");
  if (!skills?.length) return maybe(effect, say("The copy shows no skill granted by this item."));
  if (skills.every(({ level }) => level >= MOST_LEVEL)) return no(say("Its level is as high already."));
  if (skills.some(({ name, level }) => level > MOST_LEVEL || name.includes("(augmented)"))) return maybe(effect, NO_LEVEL);
  return yes(skills.map(({ name, level }) => `${name}: level ${level} → ${MOST_LEVEL}`).join("\n"), { gives: { of: "skills", skills: skills.map((skill) => ({ ...skill, level: MOST_LEVEL })) } });
};

// ---- Sockets and augments

const artificer: Rule = ({ item, itemClass, known: { socketLimit } }) => {
  if (item.corrupted) return no(CORRUPTED);
  if (!isOf([...ARMOUR, ...MARTIAL, "Wand", "Staff"], itemClass)) return no(WRONG_ITEM);
  if (lines(item).some((line) => /Bejewelled|cannot (?:have|gain).*Augment Sockets/i.test(line))) return no(say("This item can't have more augment sockets."));
  const has = item.augmentSockets;
  if (has === undefined || !Number.isInteger(socketLimit) || socketLimit! < 0) return maybe(say("Adds an augment socket, if the item can have one more."), say("The copy doesn't say how many sockets this item can have."));
  if (has >= socketLimit!) return no(say("With the most sockets you said, it can't have another."));
  return yes(`Augment sockets: ${has} → ${has + 1}`, { gives: { of: "sockets", to: has + 1 } });
};

const augment = ({ effects }: (typeof data.augments)[number]): Rule => ({ item: { augmentSockets: has }, itemClass, known: { emptySockets: empty, augmentRestrictionsChecked: isAllowed } }) => {
  if (!isOf(WITH_AUGMENTS, itemClass)) return no(WRONG_ITEM);
  const given = effects.filter(({ bonded, text }) => !bonded && classesOf(text.split(": ")[0]!).includes(itemClass)).map(({ text }) => text);
  if (!given.length) return no(WRONG_ITEM);
  if (has === 0) return no(say("This item has no augment socket."));
  if (empty === 0) return no(say("No socket is empty. Putting it over another augment isn't simulated."));
  if (empty !== undefined && (!Number.isInteger(empty) || empty < 0 || empty > (has ?? Infinity))) return no(say("The item can't have that many empty sockets."));
  const effect = given.join("\n");
  if (!empty || !isAllowed) return maybe(effect, say("The copy doesn't say which sockets are empty, nor whether the item and your character can still have it. Bonded effects aren't counted."));
  return yes(effect, { note: say("As you said: it takes an empty socket. Bonded effects aren't counted."), gives: { of: "augment", lines: given } });
};

// ---- The Verisium Anvil

export const RUNEFORGING = "Verisium Runeforging";
const forge: Rule = ({ item, itemClass, baseName, known: { benchUnlocked } }) => {
  if (item.corrupted) return no(CORRUPTED);
  const isUnique = item.rarity === "Unique";
  const [recipe, another] = runeforging.recipes.filter(({ input, inputUnique, oreInput }) => input === baseName && (oreInput || inputUnique === (isUnique ? item.name : "")));
  if (!recipe || another) return maybe(say("Transforms the equipment base at the Verisium Anvil."), say("Garimpo has no recipe for this base."));
  if (!recipe.oreInput && itemClass && itemClass !== recipe.itemClass) return no(WRONG_ITEM);
  const effect = `${[recipe.inputUnique, recipe.input].filter(Boolean).join(" ")} → ${recipe.output}`;
  const more: Partial<SpecialCraft> = { materials: recipe.materials, gives: { of: "base", base: recipe.output } };
  if (!benchUnlocked || !(itemClass || recipe.oreInput)) return maybe(effect, say("Only if you have unlocked this recipe at the Anvil."), more);
  return yes(effect, { ...more, note: say("The values of its modifiers after that aren't worked out.") });
};

// ---- What is random, or gone for good

const resistanceFlux = (to: string): Rule => ({ item: { mods, corrupted, rarity } }) => {
  if (corrupted) return no(CORRUPTED);
  if (rarity !== "Magic" && rarity !== "Rare") return no(say("It is for Magic and Rare items."));
  const can = mods.filter(({ kind, qualifier }) => /^(?:pre|suf)fix$/.test(kind) && !qualifier?.includes("Fractured")).flatMap((mod) => {
    const from = mod.lines.length === 1 && /^\+\d+(?:\([^)]*\))?% to (Fire|Cold|Lightning) Resistance$/.exec(mod.lines[0]!)?.[1];
    return from && from !== to ? [`${mod.lines[0]} → ${to} Resistance`] : [];
  });
  if (!can.length) return maybe(`Turns a resistance into ${to} Resistance.`, say("Garimpo sees no resistance it could change on this item."));
  return maybe(can.join("\n"), say("Changes one of these at random. The new value isn't known."));
};

const orDestroyed = (fits: (use: Use) => string | undefined): Rule => (use) => {
  const reason = fits(use);
  return reason ? no(reason) : yes(say("Changes it in a way nobody can tell, or destroys it."), { note: RANDOM });
};
const NOT_CORRUPTED = say("The item has to be Corrupted.");
const corruptedRare = (classes: string[], effect: string, note = RANDOM): Rule => ({ item: { corrupted, rarity }, itemClass }) => {
  if (!corrupted) return no(NOT_CORRUPTED);
  if (rarity !== "Rare") return no(say("The item has to be Rare."));
  return isOf(classes, itemClass) ? maybe(effect, note) : no(WRONG_ITEM);
};
const sacrifice = (classes: string[]) => corruptedRare(classes, say("Improves a corruption enchantment, and takes away a modifier at random."), say("Garimpo can't tell whether this item's enchantment can go higher."));

const SPECIAL: Record<string, Rule> = {
  "Blazing Flux": resistanceFlux("Fire"),
  "Chilling Flux": resistanceFlux("Cold"),
  "Crackling Flux": resistanceFlux("Lightning"),
  "Void Flux": resistanceFlux("Chaos"),
  "Architect's Orb": orDestroyed(({ item, itemClass }) => (!item.corrupted ? NOT_CORRUPTED : isOf([...WORN, "Jewel"], itemClass) ? undefined : WRONG_ITEM)),
  "Crystallised Corruption": orDestroyed(({ item }) => (!item.corrupted ? NOT_CORRUPTED : item.gem?.kind === "skill" ? undefined : NOT_A_SKILL)),
  "Core Destabiliser": orDestroyed(({ item: { name, baseType } }) => ((name ?? baseType).startsWith("Soul Core of ") ? undefined : say("It is for Soul Cores."))),
  "Vaal Cultivation Orb": ({ item, itemClass }) => (item.rarity === "Unique" && isOf([...WORN, "Jewel"], itemClass)
    ? maybe(say("A Corrupted Vaal Unique has up to two modifiers replaced. Another Unique becomes a Corrupted Unique of the same type."), RANDOM)
    : no(say("It is for Unique equipment and jewels."))),
  "Vaal Siphoner": corruptedRare(JEWELLERY, say("After enough kills, a modifier at random gets worse and the others get better."), say("The copy doesn't say how many kills it has.")),
  "Yaomac's Orb of Sacrifice": sacrifice([...WEAPONS, "Quiver"]),
  "Kopec's Orb of Sacrifice": sacrifice(ARMOUR),
  "Kamasa's Orb of Sacrifice": sacrifice(JEWELLERY),
  "Yugul's Orb of Sacrifice": sacrifice(["Jewel"]),
  "Mirror of Kalandra": ({ item, itemClass }) => {
    if (item.corrupted) return no(CORRUPTED);
    if (item.rarity === "Unique" || !isOf(WORN, itemClass)) return no(say("It is for equipment that isn't Unique."));
    return yes(say("Makes a Mirrored copy, which can't be crafted any more. The item stays as it is."), { note: say("The augments that aren't Socket-Bound don't go with the copy."), gives: { of: "copy" } });
  },
  "Hinekora's Lock": ({ item }) => (item.corrupted ? no(CORRUPTED) : maybe(say("Shows, in the game, what the next currency used on it would do. Changing the item takes that away."), say("Only the game knows that result."))),
  "Orb of Extraction": ({ item, itemClass }) => {
    if (!isOf(WORN, itemClass)) return no(WRONG_ITEM);
    if (item.augmentSockets === 0) return no(say("This item has no augment socket."));
    return maybe(say("Destroys the item, and gives back its augments that aren't Socket-Bound."), say("The copy doesn't say which of its augments are."));
  },
};
export const SPECIAL_NAMES = Object.keys(SPECIAL);

// ---- All of them

const fluxName = (level: number) => `Thaumaturgic Flux (Level ${level})`;
export const THAUMATURGIC = kalguuran.levels.map(fluxName);
export const CATALYSTS = data.catalysts;
export const AUGMENTS = data.augments;

const RULES = new Map<string, Rule>([
  ...Object.entries(SPECIAL),
  ...kalguuran.levels.map((level): [string, Rule] => [fluxName(level), thaumaturgic(level)]),
  ["Perfect Flux", perfectFlux],
  [RUNEFORGING, forge],
  ["Gemcutter's Prism", prism],
  ["Lesser Jeweller's Orb", supportSockets(3)], ["Greater Jeweller's Orb", supportSockets(4)], ["Perfect Jeweller's Orb", supportSockets(5)],
  ["Vaal Armourer's Infuser", infuser(ARMOUR)], ["Vaal Blacksmith's Infuser", infuser(MARTIAL)], ["Vaal Arcanist's Infuser", infuser(CASTER)], ["Vaal Catalysing Infuser", infuser(["Ring", "Amulet"])],
  ["Artificer's Orb", artificer],
  ["Ancient Infuser", ({ item, itemClass }) => {
    if (itemClass !== "TowerAugmentation") return no(say("It is for tablets."));
    return item.corrupted ? no(CORRUPTED) : yes(say("Changes the tablet in a way nobody can tell, and Corrupts it."), { note: RANDOM });
  }],
  ...CATALYSTS.map((one): [string, Rule] => [one.name, catalyst(one)]),
]);
/** Even what can't be changed any more takes them. */
const AUGMENT_RULES = new Map(AUGMENTS.map((one) => [one.name, augment(one)]));

export function specialCraft(item: CopiedItem, itemClass: string | undefined, name: string, known: Known = {}, baseName = item.baseType): SpecialCraft {
  const use = { item, itemClass, name, known, baseName };
  const insert = AUGMENT_RULES.get(name);
  if (insert) return insert(use);
  if (item.mirrored || item.sanctified) return no(say("A Mirrored or Sanctified item can't be changed."));
  return RULES.get(name)?.(use) ?? no(say("Garimpo doesn't know what this does."));
}
