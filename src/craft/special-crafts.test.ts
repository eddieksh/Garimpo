import { beforeAll, describe, expect, it } from "vitest";
import runeforging from "../data/runeforging.json";
import gloves from "../item/fixtures/rare-gloves.txt?raw";
import { language, t } from "../i18n/i18n";
import { readItem, type CopiedItem } from "../item/item";
import { effectLines } from "./craft-words";
import { AUGMENTS, CATALYSTS, classesOf, maximumQuality, RUNEFORGING, SPECIAL_NAMES, specialCraft, THAUMATURGIC, type Known } from "./special-crafts";

const GLOVES = readItem(gloves)!;
const with_ = (changes: Partial<CopiedItem>): CopiedItem => ({ ...GLOVES, ...changes });
const withLine = (line: string) => with_({ mods: [...GLOVES.mods, { ...GLOVES.mods[0]!, kind: "implicit", lines: [line] }] });
const gem = (more: Partial<NonNullable<CopiedItem["gem"]>>, changes: Partial<CopiedItem> = {}) => with_({ baseType: "Repulsion", quality: 0, ...changes, gem: { kind: "skill", ...more } });
const works = (item: CopiedItem, itemClass: string | undefined, name: string, known?: Known) => specialCraft(item, itemClass, name, known).works;

describe("quality", () => {
  it("has a maximum the item can raise, or set", () => {
    expect([GLOVES, withLine("+20% to Maximum Quality"), withLine("Maximum Quality is 45%")].map(maximumQuality)).toEqual([20, 40, 45]);
  });
  it("goes up by five on a gem, to twenty", () => {
    const prism = (quality?: number) => specialCraft(gem({}, { quality }), undefined, "Gemcutter's Prism").gives;
    expect([prism(), prism(12), prism(18), prism(20)]).toEqual([{ of: "quality", to: 5 }, { of: "quality", to: 17 }, { of: "quality", to: 20 }, undefined]);
    expect([works(GLOVES, "Gloves", "Gemcutter's Prism"), works(gem({ kind: "support" }), undefined, "Gemcutter's Prism")]).toEqual(["no", "no"]);
  });
  it("goes over the maximum by ten at most, at some risk", () => {
    const infused = (quality: number) => specialCraft(with_({ quality }), "Gloves", "Vaal Armourer's Infuser");
    expect([infused(19).works, infused(30).works]).toEqual(["no", "no"]);
    expect(infused(20).gives).toEqual({ of: "random quality", from: 21, to: 30 });
    expect(infused(24).effect).toContain("may become Corrupted");
    const fits = [["Bow", "Blacksmith's"], ["Wand", "Arcanist's"], ["Ring", "Catalysing"]] as const;
    for (const [itemClass, kind] of fits) {
      expect(works(with_({ quality: 20 }), itemClass, `Vaal ${kind} Infuser`)).toBe("yes");
      expect(works(with_({ quality: 20 }), "Gloves", `Vaal ${kind} Infuser`)).toBe("no");
    }
  });
  it("is of one type at a time, for what the catalyst is for", () => {
    expect(CATALYSTS.filter(({ refined }) => refined)).toHaveLength(CATALYSTS.length / 2);
    expect([works(GLOVES, "Ring", "Flesh Catalyst"), works(GLOVES, "Jewel", "Flesh Catalyst"), works(GLOVES, "Jewel", "Refined Flesh Catalyst")]).toEqual(["yes", "no", "yes"]);
    const over = (qualityType?: string, quality = 20) => specialCraft(with_({ quality, qualityType }), "Ring", "Flesh Catalyst").gives;
    expect(over("Attack Modifiers")).toEqual({ of: "catalyst", type: "life", replaces: true });
    expect(over(undefined, undefined)).toMatchObject({ replaces: false });
    expect([over("Life Modifiers"), over("Life Modifiers", 15)]).toEqual([undefined, { of: "catalyst", type: "life", replaces: false }]);
  });
});

describe("gems and granted skills", () => {
  it("gives a gem its support sockets, and not fewer", () => {
    const orbs = ["Lesser", "Greater", "Perfect"].map((grade) => `${grade} Jeweller's Orb`);
    expect(orbs.map((orb) => specialCraft(gem({ supportSockets: 3 }), undefined, orb).gives)).toEqual([undefined, { of: "sockets", to: 4 }, { of: "sockets", to: 5 }]);
    expect(works(gem({}), undefined, orbs[2]!)).toBe("maybe");
  });
  it("levels a Kalguuran gem, when its own level is known", () => {
    const flux = (item: CopiedItem, level: number) => specialCraft(item, undefined, `Thaumaturgic Flux (Level ${level})`);
    const kalguuran = gem({ kalguuran: true, level: 12 });
    expect(flux(kalguuran, 13).gives).toEqual({ of: "skills", skills: [{ name: "Repulsion", level: 13 }] });
    expect([flux(kalguuran, 12), flux(gem({ level: 12 }), 13), flux(gem({ kalguuran: true, level: 12, augmentedLevel: true }), 13)].map(({ works }) => works)).toEqual(["no", "no", "maybe"]);
    expect(THAUMATURGIC).toContain("Thaumaturgic Flux (Level 13)");
  });
  it("takes the skills an item grants to level 20", () => {
    const granted = (...levels: number[]) => specialCraft(with_({ grantedSkillLevels: levels.map((level) => ({ name: "Fireball", level })) }), "Wand", "Perfect Flux");
    expect(granted(17, 20).gives).toEqual({ of: "skills", skills: [{ name: "Fireball", level: 20 }, { name: "Fireball", level: 20 }] });
    expect([granted(20), granted(17, 22), granted()].map(({ works }) => works)).toEqual(["no", "maybe", "maybe"]);
    expect(works(gem({}), undefined, "Perfect Flux")).toBe("no");
  });
});

describe("sockets and augments", () => {
  it("adds a socket only up to what the user says the item can have", () => {
    const socket = (socketLimit?: number, item = with_({ augmentSockets: 1 }), itemClass = "Gloves") => specialCraft(item, itemClass, "Artificer's Orb", { socketLimit });
    expect([socket().works, socket(1).works, socket(1.5).works]).toEqual(["maybe", "no", "maybe"]);
    expect(socket(2).gives).toEqual({ of: "sockets", to: 2 });
    expect([socket(2, GLOVES, "Ring").works, socket(2, withLine("Bejewelled")).works]).toEqual(["no", "no"]);
  });
  it("gives what the augment gives to that type of item, without what is Bonded", () => {
    const rune = (itemClass: string) => specialCraft(with_({ augmentSockets: 1 }), itemClass, "Iron Rune", { emptySockets: 1, augmentRestrictionsChecked: true });
    expect(rune("Bow").effect).toContain("Physical");
    expect(rune("Wand").effect).toContain("40% increased Spell Damage");
    expect(rune("Bow").gives).toEqual({ of: "augment", lines: [rune("Bow").effect] });
    expect(rune("Ring").works).toBe("no");
  });
  it("needs an empty socket, which only the user can say", () => {
    const item = with_({ augmentSockets: 1 });
    const insert = (emptySockets?: number, augmentRestrictionsChecked = true, over = item) => works(over, "Bow", "Iron Rune", { emptySockets, augmentRestrictionsChecked });
    expect([insert(), insert(1, false), insert(1)]).toEqual(["maybe", "maybe", "yes"]);
    expect([0, 2, -1, 0.5, NaN, Infinity].map((empty) => insert(empty))).toEqual(Array(6).fill("no"));
    expect([insert(3, true, with_({ augmentSockets: undefined })), insert(1, true, with_({ augmentSockets: 0 }))]).toEqual(["yes", "no"]);
  });
  it("takes augments even when nothing else can change it", () => {
    for (const state of [{ corrupted: true }, { mirrored: true }, { sanctified: true }]) {
      const item = with_({ ...state, augmentSockets: 1 });
      expect(works(item, "Bow", "Iron Rune", { emptySockets: 1, augmentRestrictionsChecked: true })).toBe("yes");
      expect(works(item, "Bow", "Artificer's Orb", { socketLimit: 2 })).toBe("no");
    }
  });
  it("knows every type of item the augments speak of", () => {
    const all = classesOf("All Equipment");
    const labels = new Set(AUGMENTS.flatMap(({ effects }) => effects.map(({ text }) => text.split(": ")[0]!)));
    expect([...labels].filter((label) => !classesOf(label).every((one) => all.includes(one)))).toEqual([]);
    expect(classesOf("One Hand Mace, Two Hand Mace or Quarterstaff")).toEqual(["One Hand Mace", "Two Hand Mace", "Warstaff"]);
    expect(classesOf("Other Shields")).not.toContain("Buckler");
    for (const itemClass of [undefined, "Map", "Jewel", "TowerAugmentation"]) expect(works(GLOVES, itemClass, "Adept Rune")).toBe("no");
  });
});

describe("the anvil", () => {
  const forged = (changes: Partial<CopiedItem>, itemClass?: string, benchUnlocked = true) => specialCraft(with_(changes), itemClass, RUNEFORGING, { benchUnlocked });
  it("makes another base, once its recipe is unlocked", () => {
    const base = { baseType: "Rusted Cuirass" };
    expect(forged(base, "Body Armour")).toMatchObject({ works: "yes", gives: { of: "base", base: "Runeforged Rusted Cuirass" }, materials: [{ name: "Verisium", count: 20 }] });
    expect(forged(base, "Body Armour", false)).toMatchObject({ works: "maybe", materials: [{ name: "Verisium" }] });
    expect([forged(base, "Ring"), forged({ ...base, corrupted: true }, "Body Armour"), forged({ baseType: "Nothing" })].map(({ works }) => works)).toEqual(["no", "no", "maybe"]);
  });
  it("tells a Unique by its name, not by its base", () => {
    const { input: baseType, inputUnique: name, itemClass, output } = runeforging.recipes.find(({ inputUnique }) => inputUnique)!;
    expect(forged({ rarity: "Unique", name, baseType }, itemClass).gives).toEqual({ of: "base", base: output });
    const another = forged({ rarity: "Unique", name: "Another", baseType }, itemClass);
    expect([another.works, another.materials]).toEqual(["maybe", undefined]);
  });
});

describe("what is random, or gone for good", () => {
  const over = (name: string, changes: Partial<CopiedItem>, itemClass: string | undefined = "Gloves") => specialCraft(with_(changes), itemClass, name);
  it("shows which resistances a flux could change", () => {
    const { effect, works } = over("Void Flux", {});
    expect(works).toBe("maybe");
    expect(effect).toMatch(/to Fire Resistance → Chaos Resistance/);
    expect(over("Blazing Flux", {}).effect).not.toMatch(/Fire Resistance → /);
    expect([over("Void Flux", { corrupted: true }), over("Void Flux", { rarity: "Unique" })].map(({ works }) => works)).toEqual(["no", "no"]);
  });
  it("only takes what each is for", () => {
    const corrupted = { corrupted: true };
    const cases: [string, Partial<CopiedItem>, string | undefined, string][] = [
      ["Architect's Orb", {}, "Gloves", "no"], ["Architect's Orb", corrupted, "Gloves", "yes"], ["Architect's Orb", corrupted, "Map", "no"],
      ["Crystallised Corruption", { ...corrupted, gem: { kind: "skill" } }, undefined, "yes"], ["Crystallised Corruption", { ...corrupted, gem: { kind: "support" } }, undefined, "no"],
      ["Core Destabiliser", { name: undefined, baseType: "Soul Core of Opiloti" }, "SoulCore", "yes"], ["Core Destabiliser", { name: undefined, baseType: "Iron Rune" }, "SoulCore", "no"],
      ["Vaal Siphoner", corrupted, "Ring", "maybe"], ["Vaal Siphoner", {}, "Ring", "no"], ["Vaal Siphoner", corrupted, "Gloves", "no"],
      ["Kopec's Orb of Sacrifice", corrupted, "Gloves", "maybe"], ["Kopec's Orb of Sacrifice", corrupted, "Ring", "no"], ["Kamasa's Orb of Sacrifice", corrupted, "Ring", "maybe"],
      ["Vaal Cultivation Orb", { rarity: "Unique" }, "Gloves", "maybe"], ["Vaal Cultivation Orb", {}, "Gloves", "no"],
      ["Orb of Extraction", { augmentSockets: 1 }, "Gloves", "maybe"], ["Orb of Extraction", { augmentSockets: 0 }, "Gloves", "no"],
      ["Hinekora's Lock", {}, "Gloves", "maybe"], ["Hinekora's Lock", corrupted, "Gloves", "no"],
      ["Ancient Infuser", {}, "TowerAugmentation", "yes"], ["Ancient Infuser", {}, "Gloves", "no"],
    ];
    expect(cases.map(([name, changes, itemClass]) => specialCraft(with_(changes), itemClass, name).works)).toEqual(cases.map(([, , , expected]) => expected));
  });
  it("copies with a Mirror only what can still change", () => {
    expect(over("Mirror of Kalandra", {}).gives).toEqual({ of: "copy" });
    for (const state of [{ corrupted: true }, { mirrored: true }, { sanctified: true }, { rarity: "Unique" }]) expect(over("Mirror of Kalandra", state).works).toBe("no");
  });
});

describe("in Portuguese", () => {
  beforeAll(() => { language.value = "pt"; return () => { language.value = "en"; }; });
  it("says all of it, on any item, and changes none", () => {
    const names = [...SPECIAL_NAMES, ...THAUMATURGIC, ...CATALYSTS.map(({ name }) => name), RUNEFORGING, "Perfect Flux", "Gemcutter's Prism", "Greater Jeweller's Orb", "Vaal Armourer's Infuser", "Artificer's Orb", "Ancient Infuser", "Iron Rune", "Nothing"];
    const items = [GLOVES, with_({ corrupted: true }), with_({ mirrored: true }), with_({ rarity: "Unique" }), with_({ quality: 30 }), with_({ quality: undefined }), with_({ grantedSkillLevels: [{ name: "Fireball", level: 9 }] }),
      gem({ level: 3, kalguuran: true, supportSockets: 2 }), gem({ kalguuran: true }), with_({ corrupted: true, gem: { kind: "skill" } })];
    const before = JSON.stringify(items);
    // The game's own words, the names of bases and of skills stay as they are.
    const isEnglish = (text: string) => /\b(?:the|its|this|that|of|with|has|can't|level \d)\b/i.test(text) && !/ → Runeforged| → Runemastered/.test(text);
    const english = new Set<string>();
    for (const item of items) for (const itemClass of [undefined, "Gloves", "Ring", "Jewel", "TowerAugmentation"]) for (const name of names) for (const known of [{}, { socketLimit: 4, emptySockets: 1, augmentRestrictionsChecked: true, benchUnlocked: true }]) {
      const { effect, reason, note } = specialCraft(item, itemClass, name, known);
      for (const text of [...effectLines(effect), t(reason ?? ""), t(note ?? "")]) if (isEnglish(text)) english.add(text);
    }
    expect([...english]).toEqual([]);
    expect(JSON.stringify(items)).toBe(before);
  });
});
