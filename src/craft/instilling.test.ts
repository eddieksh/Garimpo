import { describe, expect, it } from "vitest";
import raw from "../data/instilling.json";
import { modData } from "../data/mod-data";
import distorted from "../item/fixtures/distorted-amulet.txt?raw";
import rareGloves from "../item/fixtures/rare-gloves.txt?raw";
import { readItem, type CopiedItem } from "../item/item";
import { TRADE_DATA } from "../trade/site-lists";
import { craftContext } from "./craft-item";
import { newSession, type CraftState } from "./craft-session";
import {
  emotionMaterials, INSTIL_PASSIVES, INSTILLING_EMOTIONS, INSTILLING_SOURCE, instilledLimit, instilledOn, isRavenTouched, otherOrders, readInstilled, searchPassives, withEmotions, type InstilPassive,
} from "./instilling";
import { methodStatus } from "./method-status";
import { craftMethods, INSTILLING, searchMethods } from "./methods";
import { INSTIL_REPLACES, startCraft } from "./simulate";

const CATACLYSM = ["Liquid Envy", "Concentrated Liquid Suffering", "Concentrated Liquid Isolation"];
const METHODS = craftMethods(modData);
const names = (passives: InstilPassive[]) => passives.map(({ name }) => name);
const called = (name: string) => INSTIL_PASSIVES.find((passive) => passive.name === name)!;
const amulet = (...enchants: string[]): CopiedItem => ({ ...readItem("Item Class: Amulets\nRarity: Rare\nTest Charm\nGold Amulet\n--------\nItem Level: 75\n--------\n{ Prefix Modifier \"Virile\" (Tier: 3) — Life }\n+92(85-99) to maximum Life")!, enchants });
const stateOf = (item: CopiedItem) => newSession(item).start;
const statusOn = (item: CopiedItem, name = INSTILLING) => methodStatus(METHODS.find((method) => method.name === name)!, craftContext(item, modData));

function instilling(state: CraftState) {
  const context = craftContext(state.item, modData, [], state.assumptions);
  const method = METHODS.find(({ name }) => name === INSTILLING)!;
  const stage = startCraft(method, methodStatus(method, context), context, state);
  if (stage.type !== "instil") throw new Error(`It asks for ${stage.type}`);
  return (name: string) => stage.next(called(name));
}
function instilled(state: CraftState, name: string) {
  const end = instilling(state)(name);
  if (end.type !== "done") throw new Error(`It ends in ${end.type}`);
  return end;
}

describe("the recipes", () => {
  it("are of the passives the trade site can look for on an amulet", () => {
    const site = TRADE_DATA.stats.flatMap(([id, text, groups]) => {
      const skill = /^stat_2954116742\|(\d+)$/.exec(id)?.[1];
      return skill && groups.some((group) => TRADE_DATA.statGroups[group]!.id === "enchant") ? [`${skill} ${text}`] : [];
    });
    expect(INSTIL_PASSIVES.map(({ skill, name }) => `${skill} Allocates ${name}`).sort()).toEqual(site.sort());
    expect(site.length).toBeGreaterThan(900);
  });
  it("have three emotions each, in an order that gives nothing else", () => {
    for (const passive of INSTIL_PASSIVES) {
      expect(passive.emotions).toHaveLength(3);
      expect(withEmotions(passive.emotions)).toEqual([passive]);
      expect(passive.effect).toMatch(/^[^[\]|]*\w[^[\]|]*$/);
    }
    const saidByTheGame = METHODS.filter(({ directions }) => directions?.includes("Instil Amulets")).map(({ name }) => name);
    expect([...INSTILLING_EMOTIONS].sort()).toEqual(saidByTheGame.sort());
    expect([...new Set(INSTIL_PASSIVES.flatMap(({ emotions }) => emotions))].sort()).toEqual([...INSTILLING_EMOTIONS].sort());
  });
  it("say where they come from, and take little room", () => {
    expect(INSTILLING_SOURCE.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(INSTILLING_SOURCE.date).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(JSON.stringify(raw).length).toBeLessThan(200_000);
  });
});

describe("looking for one", () => {
  it("goes by the name first, then by what it does", () => {
    const found = (words: string) => names(searchPassives(INSTIL_PASSIVES, words));
    expect(found("cataclysm")[0]).toBe("Cataclysm");
    expect(found("aftershock molten")).toContain("Cataclysm");
    expect(found("devastation").filter((name) => name === "Devastation")).toHaveLength(2);
    expect(found("zzzz")).toEqual([]);
    expect(searchMethods(METHODS, "Cataclysm").map(({ name }) => name)).toContain(INSTILLING);
  });
  it("goes by the emotions in their order, and tells what another order gives", () => {
    const backwards = [...CATACLYSM].reverse();
    expect(names(withEmotions(CATACLYSM))).toEqual(["Cataclysm"]);
    expect(names(withEmotions(CATACLYSM.slice(0, 1)))).toContain("Cataclysm");
    expect([names(withEmotions(backwards)).includes("Cataclysm"), names(otherOrders(backwards)).includes("Cataclysm")]).toEqual([false, true]);
    expect([withEmotions(["Liquid Joy"]), otherOrders(["Liquid Joy", "a", "b"])]).toEqual([[], []]);
  });
});

describe("what an item has", () => {
  it("is read in its enchantments", () => {
    const on = instilledOn(amulet("+10 to Strength", "Allocates Succour"));
    expect(on.map(({ index, name, passives }) => [index, name, names(passives)])).toEqual([[1, "Succour", ["Succour"]]]);
    expect(names(readInstilled("Allocates Zarokh’s Gift")!.passives)).toEqual(["Zarokh's Gift"]);
    expect(readInstilled("+10 to Strength")).toBeUndefined();
  });
  it("may be one of two, or none Garimpo knows", () => {
    expect(names(readInstilled("Allocates Strike True")!.passives)).toEqual(["Strike True", "Strike True"]);
    expect(readInstilled("Allocates Something New")).toEqual({ name: "Something New", passives: [] });
  });
  it("isn't what a Distorted Amulet allocates by itself", () => {
    const item = readItem(distorted)!;
    expect(instilledOn(item)).toEqual([]);
    expect(instilled(stateOf(item), "Cataclysm").state.item).toMatchObject({ allocations: item.allocations, enchants: ["Allocates Cataclysm"] });
  });
});

describe("the step", () => {
  it("adds the passive, for its emotions", () => {
    const before = stateOf(amulet());
    const { state, materials, log } = instilled(before, "Cataclysm");
    expect(state).toEqual({ ...before, item: amulet("Allocates Cataclysm") });
    expect(materials).toEqual(CATACLYSM.map((name) => ({ name, count: 1 })));
    expect(log.map(({ vars }) => vars)).toContainEqual({ first: CATACLYSM[0], second: CATACLYSM[1], third: CATACLYSM[2] });
    const doubled = INSTIL_PASSIVES.find(({ emotions: [first, second, third] }) => first === second && second !== third)!;
    expect(emotionMaterials(doubled)).toEqual([{ name: doubled.emotions[0], count: 2 }, { name: doubled.emotions[2], count: 1 }]);
  });
  it("takes the place of the one there, and says it is only deduced", () => {
    for (const old of ["Allocates Succour", "Allocates Something New"]) {
      const { state: { item, notes }, log } = instilled(stateOf(amulet(old)), "Cataclysm");
      expect([item.enchants, notes, log[0]!.mod]).toEqual([["Allocates Cataclysm"], [INSTIL_REPLACES], old]);
    }
    expect(instilling(stateOf(amulet("Allocates Succour")))("Succour").type).toBe("blocked");
  });
  it("takes no place while the item can have more, then asks whose", () => {
    const item = { ...amulet("(10-15)% increased Rarity of Items found"), mods: [{ kind: "unique" as const, tags: [], lines: ["Can have 3 additional Instilled Modifiers"] }] };
    expect([instilledLimit(item), instilledLimit(amulet())]).toEqual([4, 1]);
    const four = ["Cataclysm", "Succour", "Abasement", "Acceleration"];
    const full = four.reduce((state, name) => instilled(state, name).state, stateOf(item));
    expect([full.item.enchants, full.notes]).toEqual([[...item.enchants, ...four.map((name) => `Allocates ${name}`)], []]);
    const whose = instilling(full)("Adaptive Skin");
    if (whose.type !== "text") throw new Error(whose.type);
    expect(whose.options).toHaveLength(4);
    const end = whose.next(2);
    expect(end.type === "done" && end.state.item.enchants[3]).toBe("Allocates Adaptive Skin");
  });
  it("is for amulets, and for what is Raven-Touched", () => {
    const gloves = readItem(rareGloves)!;
    const touched = { ...gloves, runes: ["Helmets: Raven-Touched"] };
    expect([isRavenTouched(gloves), isRavenTouched(touched)]).toEqual([false, true]);
    expect([amulet(), touched, gloves, { ...amulet(), corrupted: true }].map((item) => statusOn(item).state)).toEqual(["yes", "yes", "no", "maybe"]);
    expect(statusOn(gloves).reason).toContain("Only amulets");
    expect(statusOn({ ...amulet(), corrupted: true }).reason).toContain("Not established");
    // An emotion by itself is no method of an amulet.
    expect(statusOn(amulet(), "Liquid Envy").reason).toContain("see Instilling");
    expect(statusOn(gloves, "Liquid Envy").state).toBe("no");
  });
});
