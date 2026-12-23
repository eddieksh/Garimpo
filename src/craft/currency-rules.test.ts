import { describe, expect, it } from "vitest";
import { modData } from "../data/mod-data";
import magicSword from "../item/fixtures/magic-sword.txt?raw";
import rareCrossbow from "../item/fixtures/rare-crossbow.txt?raw";
import rareGloves from "../item/fixtures/rare-gloves.txt?raw";
import { readItem, type CopiedItem } from "../item/item";
import { craftContext } from "./craft-item";
import { CURRENCIES, currencyById, gradesFor, omensFor, type CurrencyId, type Grade } from "./currencies";
import { applyCurrency, combineOutcomes, type CurrencyOutcome } from "./currency-rules";

type Mod = CopiedItem["mods"][number];
const GLOVES = readItem(rareGloves)!; // Full: three prefixes, then three suffixes.
const with_ = (changes: Partial<CopiedItem>): CopiedItem => ({ ...GLOVES, ...changes });
const changed = (place: number, changes: Partial<Mod>) => with_({ mods: GLOVES.mods.map((mod, at) => (at === place ? { ...mod, ...changes } : mod)) });
/** With only its first modifiers. */
const holding = (count: number, rarity = "Rare") => with_({ rarity, mods: GLOVES.mods.slice(0, count) });
const NORMAL = holding(0, "Normal"), MAGIC = holding(1, "Magic");
const jewel = (baseType: string) => with_({ baseType, itemClass: "Jewels", name: "Test Jewel" });

interface How { grade?: Grade; omens?: string[]; itemClass?: string; levels?: (number | undefined)[] }
function tried(id: CurrencyId, item = GLOVES, { grade = "normal", omens = [], itemClass, levels }: How = {}): CurrencyOutcome {
  const { possible, currency } = craftContext(item, modData, omens.map((omen) => `Omen of ${omen}`));
  return applyCurrency(item, possible!, id, grade, { ...currency, ...(itemClass && { itemClass }), ...(levels && { modLevels: levels }) });
}
const refused = (...how: Parameters<typeof tried>) => tried(...how).error;
const sizes = ({ prefixes, suffixes }: Pick<CurrencyOutcome, "prefixes" | "suffixes">) => [prefixes, suffixes].map((side) => side && side.length > 0);
const levels = ({ prefixes, suffixes }: CurrencyOutcome) => [...(prefixes ?? []), ...(suffixes ?? [])].flatMap(({ tiers }) => tiers.map(({ level }) => level));

describe("whether it can be used", () => {
  it("depends on the rarity", () => {
    const RARITIES = { Normal: NORMAL, Magic: MAGIC, Rare: holding(4) };
    const works = (id: CurrencyId) => Object.entries(RARITIES).filter(([, item]) => !refused(id, item)).map(([rarity]) => rarity);
    const expected: Partial<Record<CurrencyId, string[]>> = {
      transmute: ["Normal"], chance: ["Normal"], aug: ["Magic"], regal: ["Magic"], alch: ["Normal", "Magic"], exalted: ["Rare"], chaos: ["Rare"], alloy: ["Rare"], fracture: ["Rare"], desecrate: ["Rare"],
      essence: ["Magic", "Rare"], annul: ["Magic", "Rare"], reforge: ["Magic", "Rare"],
    };
    for (const [id, rarities] of Object.entries(expected)) expect(works(id as CurrencyId), id).toEqual(rarities);
    expect([refused("transmute"), refused("aug"), refused("exalted", NORMAL)]).toEqual([expect.stringContaining("Normal"), expect.stringContaining("Magic"), expect.stringContaining("Rare")]);
  });
  it("ends once the item is closed", () => {
    for (const [state, item] of Object.entries({ Corrupted: with_({ corrupted: true }), Sanctified: with_({ sanctified: true }), Mirrored: with_({ mirrored: true }) }))
      for (const { id } of CURRENCIES) expect(refused(id, item), id).toContain(state);
  });
  it("is no for what can't be Rare", () => {
    const flask = readItem("Item Class: Mana Flasks\nRarity: Magic\nCompact Gargantuan Mana Flask\n--------\nItem Level: 41\n--------\n{ Prefix Modifier \"Compact\" (Tier: 7) }\n48(46-50)% increased Amount Recovered")!;
    const empty = { ...flask, rarity: "Normal", mods: [] };
    expect([refused("regal", flask), refused("alch", empty)]).toEqual([expect.stringContaining("can't be made Rare"), expect.stringContaining("can't be made Rare")]);
    expect([refused("annul", flask), refused("transmute", empty)]).toEqual([undefined, undefined]);
    expect(refused("regal", { ...MAGIC, itemClass: "Tablet" })).toContain("tablets");
  });
  it("is no with two opposite omens, whose effect together nobody states", () => {
    for (const [id, omen] of [["exalted", "Exaltation"], ["chaos", "Erasure"], ["annul", "Annulment"]] as const)
      expect(refused(id, holding(4), { omens: [`Sinistral ${omen}`, `Dextral ${omen}`] })).toContain("opposite omens");
  });
});

describe("quality", () => {
  const FOR: Partial<Record<CurrencyId, [works: string, doesnt: string]>> = { scrap: ["Gloves", "Ring"], whetstone: ["Bow", "Wand"], etcher: ["Sceptre", "Bow"], bauble: ["LifeFlask", "UtilityFlask"] };
  it("is for some types of item each, up to 20%", () => {
    for (const [id, [works, doesnt]] of Object.entries(FOR) as [CurrencyId, [string, string]][]) {
      const at = (quality: number, itemClass = works) => refused(id, with_({ quality }), { itemClass });
      expect([at(19), at(0, doesnt)], id).toEqual([undefined, expect.any(String)]);
      expect([at(20), at(30)], id).toEqual([expect.stringContaining("20%"), expect.stringContaining("20%")]);
    }
  });
  it("neither adds nor takes away a modifier", () => {
    expect(tried("scrap", with_({ quality: 0 }))).toMatchObject({ prefixes: null, suffixes: null, info: expect.stringContaining("does not add or remove") });
    expect(tried("scrap", with_({ quality: 0 })).removable).toBeUndefined();
  });
});

describe("what it adds", () => {
  it("goes where there is room", () => {
    expect(sizes(tried("aug", MAGIC))).toEqual([null, true]);
    // Rare, it has room for two more prefixes.
    expect(sizes(tried("regal", MAGIC))).toEqual([true, true]);
    expect(sizes(tried("exalted", holding(3)))).toEqual([null, true]);
    expect(refused("exalted")).toContain("No free affix");
    expect(sizes(tried("exalted", readItem(rareCrossbow)!))).toEqual([true, true]);
  });
  it("isn't of a low level with the better ones", () => {
    const [low, middle, high] = (["normal", "greater", "perfect"] as const).map((grade) => tried("exalted", holding(1), { grade }));
    expect([low, middle, high].map((outcome) => outcome!.minLevel)).toEqual([0, 35, 50]);
    expect(Math.min(...levels(high!))).toBeGreaterThanOrEqual(50);
    expect(Math.min(...levels(low!))).toBeLessThan(35);
  });
  it("is on the side the omen says", () => {
    expect(sizes(tried("exalted", holding(1), { omens: ["Sinistral Exaltation"] }))).toEqual([true, null]);
    expect(sizes(tried("exalted", holding(1), { omens: ["Dextral Exaltation"] }))).toEqual([null, true]);
  });
  it("can be of a family that goes away, with an Orb of Alchemy", () => {
    const alch = tried("alch", MAGIC);
    expect(alch.removal).toContain("Removes all your modifiers");
    const families = ({ prefixes }: CurrencyOutcome) => prefixes!.map(({ type }) => type);
    expect(families(alch).length).toBeGreaterThan(families(tried("regal", MAGIC)).length);
    // Both sides taken, a Magic item still becomes one with room.
    const sword = readItem(magicSword)!;
    expect([sizes(tried("regal", sword)), sizes(tried("alch", sword))]).toEqual([[true, true], [true, true]]);
  });
  it("of several currencies is told together, with which of them can add it", () => {
    const outcomes = (["exalted", "chaos", "aug"] as const).map((id) => ({ id, outcome: tried(id, holding(1), { grade: id === "exalted" ? "perfect" : "normal" }) }));
    const { suffixes } = combineOutcomes(outcomes);
    expect(new Set(suffixes!.map(({ by }) => by.join()))).toEqual(new Set(["exalted,chaos", "chaos"]));
    const both = suffixes!.find(({ by }) => by.length === 2)!;
    expect(both.tiers.map(({ tier }) => tier)).toEqual([...new Set([...both.tiersBy.exalted!, ...both.tiersBy.chaos!].map(({ tier }) => tier))].sort((a, b) => a - b));
    expect(combineOutcomes([{ id: "aug", outcome: tried("aug") }])).toEqual({ prefixes: null, suffixes: null });
  });
});

describe("what it takes away", () => {
  const ALL = [0, 1, 2, 3, 4, 5];
  it("is one of them all, at random", () => {
    for (const id of ["chaos", "annul"] as const) expect(tried(id)).toMatchObject({ removable: ALL, removeChance: 1 / 6, removal: expect.stringMatching(/one of your 6 modifiers at random \(16\.7%/) });
    expect(tried("exalted", holding(4)).removable).toBeUndefined();
    expect([tried("chaos").destructive, !!tried("exalted", holding(4)).destructive]).toEqual([true, false]);
  });
  it("is never what is Fractured", () => {
    expect(tried("annul", changed(1, { qualifier: "Fractured" })).removable).toEqual(ALL.filter((place) => place !== 1));
  });
  it("is the lowest with the Omen of Whittling, as far as the levels are known", () => {
    const whittled = (levels?: (number | undefined)[]) => tried("chaos", GLOVES, { omens: ["Whittling"], levels });
    expect(whittled([50, 40, 30, 60, 60, 60])).toMatchObject({ removable: [2], removeChance: 1, removal: expect.stringContaining("level 30") });
    expect(whittled([10, 40, 10, 60, 60, 60])).toMatchObject({ removable: [0, 2], removeChance: 0.5 });
    expect(whittled([50, undefined, 30, 60, 60, 60]).removable).toEqual([1, 2]);
    expect(whittled([]).removable).toEqual(ALL);
    // The game's data has the levels of these.
    expect(whittled().removable!.length).toBeLessThan(6);
  });
  it("is what the material says, with alloys, whose result is known", () => {
    const alloy = tried("alloy");
    expect(alloy.essences!.find(({ name }) => name === "Adaptive Alloy")!.text).toBe("(10-15)% increased Attack Speed while missing Runic Ward");
    expect(alloy.essences!.filter(({ name }) => !name.endsWith("Alloy"))).toEqual([]);
    expect([alloy.destructive, alloy.removable, alloy.removeChance]).toEqual([true, ALL, undefined]);
    expect(tried("alloy", GLOVES, { omens: ["Sinistral Crystallisation"] }).removable).toEqual([0, 1, 2]);
    expect(refused("alloy", with_({ mods: GLOVES.mods.map((mod) => ({ ...mod, qualifier: "Fractured" })) }))).toContain("No modifier to remove");
    // Garimpo doesn't say what it doesn't know.
    const crafted = tried("alloy", changed(0, { qualifier: "Crafted" }));
    expect([crafted.essences, crafted.info]).toEqual([undefined, expect.stringContaining("not modelled")]);
  });
});

describe("essences and emotions", () => {
  const names = (outcome: CurrencyOutcome) => outcome.essences!.map(({ name }) => name);
  it("are for the item's type, and its rarity", () => {
    const [magic, rare] = [tried("essence", MAGIC), tried("essence")];
    expect(magic.essences).toContainEqual(expect.objectContaining({ name: "Essence of the Body", text: expect.stringContaining("maximum Life") }));
    expect([names(magic), names(rare)].map((all) => all.some((name) => name.startsWith("Perfect")))).toEqual([false, true]);
    expect([!!magic.destructive, rare.destructive]).toEqual([false, true]);
  });
  it("go by the base on a jewel, and the Ancient ones by themselves", () => {
    const ire = (base: string) => tried("emotion", jewel(base)).essences!.find(({ name }) => name === "Diluted Liquid Ire")?.text;
    expect([ire("Ruby"), ire("Sapphire")]).toEqual(["(12-18)% increased Armour", "(12-18)% increased maximum Energy Shield"]);
    expect(new Set(names(tried("emotion", jewel("Time-Lost Ruby"))).map((name) => name.split(" ")[0]))).toEqual(new Set(["Ancient"]));
    expect(names(tried("emotion", jewel("Ruby"))).filter((name) => name.startsWith("Ancient"))).toEqual([]);
    expect(refused("emotion")).toBe("This currency can't be used on this item.");
    // The omens of the alloys and essences aren't for them.
    expect(tried("emotion", jewel("Ruby"), { omens: ["Sinistral Crystallisation"] }).removable).toEqual(tried("emotion", jewel("Ruby")).removable);
  });
});

describe("desecration", () => {
  it("takes the bone of the item's type, and removes one when there is no room", () => {
    const rib = tried("desecrate", GLOVES, { grade: "preserved" });
    expect([rib.bone?.name, sizes(rib), rib.removable?.length]).toEqual(["Preserved Rib", [true, true], 6]);
    expect(new Set(rib.suffixes!.map(({ abyssal }) => !!abyssal))).toEqual(new Set([true, false]));
    expect(tried("desecrate", holding(4), { grade: "preserved" }).removable).toBeUndefined();
    expect(Math.min(...levels(tried("desecrate", GLOVES, { grade: "ancient" })))).toBeGreaterThanOrEqual(40);
  });
  it("follows its omens", () => {
    expect(sizes(tried("desecrate", GLOVES, { grade: "preserved", omens: ["Sinistral Necromancy"] }))).toEqual([true, null]);
    expect(refused("desecrate", GLOVES, { grade: "preserved", omens: ["the Blackblooded"] })).toContain("weapons and jewellery");
  });
  it("is done once: then what the Well of Souls may reveal is shown", () => {
    expect(refused("desecrate", changed(0, { qualifier: "Desecrated" }), { grade: "preserved" })).toContain("again");
    const hidden = tried("desecrate", changed(3, { lines: ["Unrevealed Desecrated Suffix"], qualifier: "Desecrated" }), { grade: "preserved" });
    expect([hidden.error, sizes(hidden), hidden.note]).toEqual([undefined, [null, true], expect.stringContaining("Well of Souls")]);
  });
});

describe("the Fracturing Orb", () => {
  it("takes one of at least four, but for the Desecrated", () => {
    expect(tried("fracture")).toMatchObject({ fracturable: [0, 1, 2, 3, 4, 5], fractureChance: 1 / 6, info: expect.stringContaining("one of your 6 modifiers") });
    expect(tried("fracture", changed(0, { qualifier: "Desecrated" })).fracturable).toEqual([1, 2, 3, 4, 5]);
    expect(refused("fracture", holding(3))).toContain("at least 4");
    expect(refused("fracture", with_({ mods: GLOVES.mods.slice(0, 4).map((mod, place) => (place ? mod : { ...mod, qualifier: "Desecrated" })) }))).toContain("Desecrated");
  });
});

it("the Vaal Orb shows the enchantments the base can have", () => {
  const { enchants } = tried("vaal");
  expect(enchants!.length).toBeGreaterThan(3);
  expect(enchants).toEqual(craftContext(GLOVES, modData).currency.corruptions);
});

describe("reforging", () => {
  const materials = (grade: Grade, itemClass?: string) => tried("reforge", GLOVES, { grade, itemClass }).materials?.map(({ name }) => name);
  it("has its own materials for each type of item", () => {
    const grades = (itemClass: string) => gradesFor(currencyById("reforge"), itemClass)!.map(({ id }) => id);
    expect([grades("Gloves"), grades("Jewel"), grades("LifeFlask")]).toEqual([["normal", "greater", "perfect", "upgrading", "bloodmark"], ["normal"], []]);
    expect([materials("normal"), materials("perfect"), materials("bloodmark")]).toEqual([["Scarlet Hide"], ["Undying Hide"], ["Bloodvial of Eldra"]]);
    expect([materials("normal", "Bow"), materials("bloodmark", "Amulet")]).toEqual([["Crimson Iron"], ["Bloodvial of Rithva", "Bloodvial of Sevira"]]);
  });
  it("asks for a level, and for nothing Fractured", () => {
    const greater = tried("reforge", GLOVES, { grade: "greater" });
    expect([greater.minLevel, Math.min(...levels(greater)) >= 35, greater.removable?.length]).toEqual([35, true, 6]);
    expect([refused("reforge", GLOVES, { grade: "upgrading" }), refused("reforge", with_({ itemLevel: 35 }), { grade: "upgrading" })]).toEqual([expect.stringContaining("35 or less"), undefined]);
    expect(refused("reforge", changed(0, { qualifier: "Fractured" }))).toContain("Fractured");
  });
  it("puts a Bloodforged suffix in the place of another, from level 65", () => {
    const blood = tried("reforge", GLOVES, { grade: "bloodmark" });
    expect([sizes(blood), blood.removable]).toEqual([[null, true], [3, 4, 5]]);
    expect(blood.suffixes!.flatMap(({ tiers }) => tiers.map(({ text }) => text)).join()).toContain("Blind Effect");
    expect(refused("reforge", with_({ itemLevel: 60 }), { grade: "bloodmark" })).toContain("level 65");
  });
});

describe("the list of them", () => {
  it("offers only the omens there still are, but knows the others", () => {
    const names = (...of: Parameters<typeof omensFor>) => omensFor(...of).map(({ name }) => name);
    expect([names("regal"), names("alch")]).toEqual([[], []]);
    expect(names("annul")).not.toContain("Omen of Greater Annulment");
    expect(names("exalted").filter((name) => name.includes("Homogenising"))).toEqual([]);
    expect(names("regal", undefined, true)).toContain("Omen of Dextral Coronation");
  });
  it("has a picture of its own for each", () => {
    expect(new Set(CURRENCIES.map(({ icon }) => icon)).size).toBe(CURRENCIES.length);
  });
});
