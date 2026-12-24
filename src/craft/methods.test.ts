import { describe, expect, it } from "vitest";
import { modData } from "../data/mod-data";
import runeforging from "../data/runeforging.json";
import magicSword from "../item/fixtures/magic-sword.txt?raw";
import normalFlask from "../item/fixtures/normal-flask.txt?raw";
import normalRelic from "../item/fixtures/normal-relic.txt?raw";
import rareGloves from "../item/fixtures/rare-gloves.txt?raw";
import uniqueBelt from "../item/fixtures/unique-belt.txt?raw";
import { readItem } from "../item/item";
import { craftContext } from "./craft-item";
import { CURRENCIES, LEGACY_OMENS, REFORGE_MATERIALS } from "./currencies";
import { methodStatus } from "./method-status";
import { anvilRecipes, CATALOGUE, CRAFT_FAMILIES, craftMethods, methodOmens, methodTargets, omenTargets, searchMethods } from "./methods";
import { AUGMENTS, CATALYSTS, SPECIAL_NAMES, THAUMATURGIC } from "./special-crafts";

const METHODS = craftMethods(modData);
const named = new Map(METHODS.map((method) => [method.name, method]));
const over = (text: string) => craftContext(readItem(text)!, modData);
const GEM = "Item Class: Skill Gems\nRarity: Gem\nRepulsion\n--------\nLevel: 13\nQuality: +5%\n--------\nSockets: G G G";
const status = (name: string, text = rareGloves) => methodStatus(named.get(name)!, over(text));

describe("the list", () => {
  it("has whatever the economy sells and the rules know, each once", () => {
    // Their only names in the rules are those of their kind.
    const kinds = ["essence", "alloy", "emotion", "desecrate", "reforge"];
    const names = [
      ...CATALOGUE.entries.filter(({ category }) => category).map(({ name }) => name),
      ...Object.keys(modData.exchange ?? {}).filter((name) => !name.startsWith("Waystone (")), // Made better, not used.
      ...modData.essences.map(({ name }) => name), ...Object.keys(modData.omens), ...CURRENCIES.filter(({ id }) => !kinds.includes(id)).map(({ name }) => name),
      ...[...AUGMENTS, ...CATALYSTS].map(({ name }) => name), ...SPECIAL_NAMES, ...THAUMATURGIC,
      ...Object.values(REFORGE_MATERIALS).flatMap((grades) => Object.values(grades).flat()), ...runeforging.recipes.flatMap(({ materials }) => materials.map(({ name }) => name)),
    ];
    expect(names.length).toBeGreaterThan(1500);
    expect(names.filter((name) => !named.has(name))).toEqual([]);
    expect(named.size).toBe(METHODS.length);
  });
  it("takes in what a patch adds before the catalogue knows it", () => {
    const newer = new Map(craftMethods({ ...modData, exchange: { ...modData.exchange, "Heron Idol": "heron-idol", "Horn of Someone": "horn" } }).map((method) => [method.name, method.family]));
    expect([newer.get("Heron Idol"), newer.get("Horn of Someone")]).toEqual(["idols", "other"]);
  });
  it("has them in families, none of them empty", () => {
    const used = new Set(METHODS.map(({ family }) => family));
    expect(CRAFT_FAMILIES.map(({ id }) => id).filter((id) => !used.has(id))).toEqual([]);
    expect(used.size).toBe(CRAFT_FAMILIES.length);
  });
  it("has only the bones there are", () => {
    const bones = METHODS.filter(({ family }) => family === "desecration").map(({ name }) => name.split(" "));
    const grades = (bone: string) => bones.filter(([, name]) => name === bone).map(([grade]) => grade).sort();
    for (const bone of ["Jawbone", "Rib"]) expect(grades(bone)).toEqual(["Ancient", "Gnawed", "Preserved"]);
    expect(grades("Collarbone")).toEqual(["Altered", "Ancient", "Gnawed", "Preserved"]);
    for (const bone of ["Cranium", "Vertebrae"]) expect(grades(bone)).toEqual(["Preserved"]);
  });
  it("keeps what GGG took away apart, and offers it nowhere else", () => {
    const gone = METHODS.filter(({ family }) => family === "removed").map(({ name }) => name);
    expect(new Set(gone)).toEqual(new Set([...LEGACY_OMENS, "Omen of Recombination"]));
    expect(gone.map((name) => status(name).state)).toEqual(gone.map(() => "info"));
    expect(METHODS.flatMap((method) => methodOmens(method)).filter(({ name }) => gone.includes(name))).toEqual([]);
  });
});

describe("the search", () => {
  it("finds each by its name, and by what it gives", () => {
    expect(METHODS.filter((method) => !searchMethods(METHODS, method.name).includes(method))).toEqual([]);
    const found = searchMethods(METHODS, "Essence maximum LIFE").map(({ name }) => name);
    expect(found).toContain("Greater Essence of the Body");
    expect(found).not.toContain("Chaos Orb");
    expect(searchMethods(METHODS, " ")).toHaveLength(METHODS.length);
  });
  it("says for what a material is", () => {
    expect(methodTargets(named.get("Crimson Iron")!).map(({ text }) => text)).toEqual(["Weapons and quivers"]);
    expect(anvilRecipes("Olroth's Crest of the Sun").every(({ materials }) => materials.length > 1)).toBe(true);
  });
});

describe("on an item", () => {
  it("never says no without saying why", () => {
    for (const text of [rareGloves, magicSword, normalFlask, normalRelic, uniqueBelt, GEM]) {
      const context = over(text);
      const silent = METHODS.filter((method) => { const { state, reason } = methodStatus(method, context); return (state === "no" || state === "info") && !reason; });
      expect(silent.map(({ name }) => name)).toEqual([]);
    }
  });
  it("offers a gem only what is for gems", () => {
    const context = over(GEM);
    const families = new Set(METHODS.filter((method) => ["yes", "maybe"].includes(methodStatus(method, context).state)).map(({ family }) => family));
    expect([...families].sort()).toEqual(["gems", "special"]);
    expect(status("Vaal Orb", GEM).state).toBe("info");
  });
  it("goes by the item's rarity, type and room", () => {
    const works = ["Chaos Orb", "Preserved Rib", "Scarlet Hide", "Omen of Whittling"], fails = ["Exalted Orb", "Preserved Jawbone", "Crimson Iron", "Omen of Dextral Exaltation", "Orb of Transmutation"];
    expect(works.map((name) => status(name).state)).toEqual(works.map(() => "yes"));
    expect(fails.map((name) => status(name).state)).toEqual(fails.map(() => "no"));
    expect(status("Chaos Orb", `${rareGloves}\n--------\nCorrupted`).reason).toContain("Corrupted");
    expect(status("Chaos Orb", normalRelic).reason).toContain("relics");
  });
  it("knows which methods an omen changes, and which omens change a method", () => {
    const omens = METHODS.filter(({ engine }) => engine.by === "omen");
    expect(omens.length).toBeGreaterThan(20);
    for (const omen of omens) {
      const targets = omenTargets(omen, modData);
      expect(targets.length).toBeGreaterThan(0);
      expect(targets.filter((target) => !methodOmens(target).some(({ name }) => name === omen.name))).toEqual([]);
    }
  });
});
