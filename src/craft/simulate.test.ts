import { describe, expect, it } from "vitest";
import { modData } from "../data/mod-data";
import magicSword from "../item/fixtures/magic-sword.txt?raw";
import rareGloves from "../item/fixtures/rare-gloves.txt?raw";
import { affixRoom, readItem, type CopiedItem } from "../item/item";
import { craftContext, freeSlots, type SimulatedMod } from "./craft-item";
import { currentState, newSession, stepsCost, type CraftState } from "./craft-session";
import { INSTIL_PASSIVES } from "./instilling";
import { methodStatus } from "./method-status";
import { craftMethods, methodOmens, methodTargets, type CraftMethod } from "./methods";
import { startCraft, unrolled, type CraftStage } from "./simulate";

type Mod = CopiedItem["mods"][number];
type Done = Extract<CraftStage, { type: "done" }>;

// ---- Items

const copied = (itemClass: string, base: string, mods: string) => readItem(`Item Class: ${itemClass}\nRarity: Rare\nViper Stinger\n${base}\n--------\nItem Level: 60\n--------\n${mods}`)!;
const GLOVES = readItem(rareGloves)!; // Three prefixes, then three suffixes.
const SWORD = readItem(magicSword)!;
const DAGGER = copied("Daggers", "Charged Dirk", `{ Prefix Modifier "Serrated" (Tier: 7) — Damage, Physical, Attack }
53(50-64)% increased Physical Damage
{ Prefix Modifier "Champion's" (Tier: 4) — Damage, Physical, Attack }
53(45-54)% increased Physical Damage
+120(98-123) to Accuracy Rating
{ Suffix Modifier "of Shining" (Tier: 3) — Attack }
+10(10-20) to Accuracy Rating
5% increased Light Radius`);
const JEWEL = copied("Jewels", "Emerald", `{ Prefix Modifier "Fletcher's" (Tier: 1) — Damage, Attack }
12(6-16)% increased Damage with Bows
{ Suffix Modifier "of Haste" (Tier: 1) — Attack, Speed }
3(2-4)% increased Attack Speed`);
const NORMAL: CopiedItem = { ...GLOVES, rarity: "Normal", name: undefined, mods: [], isAdvancedCopy: true };
const withQualifier = (item: CopiedItem, place: number, qualifier: string) => ({ ...item, mods: item.mods.map((mod, at) => (at === place ? { ...mod, qualifier } : mod)) });
const ITEMS = { gloves: GLOVES, sword: SWORD, dagger: DAGGER, jewel: JEWEL, fractured: withQualifier(GLOVES, 1, "Fractured"), desecrated: withQualifier(GLOVES, 4, "Desecrated") };

// ---- Steps

const METHODS = craftMethods(modData);
const called = (name: string) => METHODS.find((method) => method.name === name)!;
const fresh = (item: CopiedItem) => newSession(item).start;
function begin(method: CraftMethod, state: CraftState, omens: string[] = []): CraftStage {
  const context = craftContext(state.item, modData, omens, state.assumptions);
  return startCraft(method, methodStatus(method, context), context, state);
}
const start = (name: string, on: CopiedItem | CraftState, ...omens: string[]) => begin(called(name), "item" in on ? on : fresh(on), omens.map((omen) => `Omen of ${omen}`));
const marking = (name: string, on: CopiedItem | CraftState, ...omens: string[]) => {
  const stage = start(name, on, ...omens);
  if (stage.type !== "mods") throw new Error(`${name} asks for ${stage.type}`);
  return stage;
};
/** To the end: of what can be chosen, always the one at `choice`, or the last. */
function toTheEnd(stage: CraftStage, choice = 0): Extract<CraftStage, { type: "done" | "blocked" }> {
  const chosen = <T>(all: T[]) => all[Math.min(choice, all.length - 1)]!;
  for (let turn = 0; turn < 20; turn++) {
    switch (stage.type) {
      case "done": case "blocked": return stage;
      case "mods": stage = stage.next([chosen(stage.options.filter(({ blocked }) => !blocked)).index]); break;
      case "family": { const family = chosen([...stage.prefixes, ...stage.suffixes]); stage = stage.next(family, family.tiers[0]!); break; }
      case "instil": stage = stage.next(chosen(INSTIL_PASSIVES)); break;
      case "text": stage = stage.next(Math.min(choice, stage.options.length - 1)); break;
      case "number": stage = stage.next(stage.max, false); break;
      default: stage = stage.next();
    }
  }
  throw new Error("It never ends");
}
function finished(stage: CraftStage, choice?: number): Done {
  const end = toTheEnd(stage, choice);
  if (end.type === "blocked") throw new Error(end.reason);
  return end;
}
const done = (name: string, on: CopiedItem | CraftState, ...omens: string[]) => finished(start(name, on, ...omens));

const changes = ({ item }: CraftState) => (item.mods as SimulatedMod[]).map(({ change }) => change);
/** Without the value rolled, which the Divine Orb leaves out. */
const written = ({ kind, name, lines }: Mod) => [kind, name, ...lines.map(unrolled)].join("|");
const kindOf = ({ engine }: CraftMethod) => (engine.by === "currency" ? engine.currency : engine.by === "guaranteed" ? (engine.essence.category ?? "essence") : engine.by);

describe("one step after the other", () => {
  it("fills a Normal item", () => {
    const chain = ["Orb of Transmutation", "Orb of Augmentation", "Regal Orb", "Exalted Orb", "Exalted Orb", "Exalted Orb"];
    let state = fresh(NORMAL);
    const rarities = chain.map((name, place) => {
      ({ state } = done(name, state));
      expect(state.item.mods).toHaveLength(place + 1);
      return state.item.rarity;
    });
    expect(rarities).toEqual(["Magic", "Magic", "Rare", "Rare", "Rare", "Rare"]);
    expect(affixRoom(state.item)).toEqual({ prefixes: { used: 3, max: 3 }, suffixes: { used: 3, max: 3 } });
    expect(start("Exalted Orb", state).type).toBe("blocked");
    // What a step adds is known better than what is copied.
    expect(craftContext(state.item, modData).unsure).toBeUndefined();
    expect(NORMAL.mods).toEqual([]);
  });
  it("never gives two modifiers of one family", () => {
    for (let choice = 0; choice < 12; choice++) {
      const { item } = finished(start("Orb of Alchemy", NORMAL), choice).state;
      expect(new Set((item.mods as SimulatedMod[]).map(({ family }) => family)).size).toBe(4);
      expect(affixRoom(item).prefixes.used).toBeLessThanOrEqual(3);
    }
  });
  it("keeps what was changed marked", () => {
    let { state } = done("Exalted Orb", DAGGER);
    expect(changes(state)).toEqual([undefined, undefined, undefined, "Added"]);
    ({ state } = done("Exalted Orb", state));
    ({ state } = done("Orb of Annulment", state));
    ({ state } = done("Divine Orb", state));
    // Its first modifier is gone; one that was added stays called so once rolled again.
    expect(changes(state)).toEqual(["Rerolled", "Rerolled", "Added", "Added"]);
    expect(DAGGER.mods.filter((mod) => "change" in mod)).toEqual([]);
  });
  it("costs what has a price, and names what has none", () => {
    const steps = [done("Orb of Transmutation", NORMAL), done("Exalted Orb", { ...GLOVES, mods: [] }, "Greater Exaltation")];
    expect(stepsCost(steps, { "Orb of Transmutation": 2, "Exalted Orb": 5 })).toEqual({ total: 7, missing: ["Omen of Greater Exaltation"] });
    expect(stepsCost([])).toEqual({ total: 0, missing: [] });
    expect(currentState(newSession(GLOVES)).item).toBe(GLOVES);
  });
});

describe("each currency", () => {
  it("Chaos: the new one goes where the other left room, of the level asked", () => {
    const stage = marking("Perfect Chaos Orb", GLOVES);
    expect([stage.options.length, stage.chance]).toEqual([6, 1 / 6]);
    const next = stage.next([0]);
    if (next.type !== "family") throw new Error(next.type);
    expect([next.prefixes.length > 0, next.suffixes]).toEqual([true, []]);
    expect(Math.min(...next.prefixes.flatMap(({ tiers }) => tiers.map(({ level }) => level)))).toBeGreaterThanOrEqual(50);
    expect(finished(next).log.map(({ text }) => text)).toEqual(["Removed: {mod}", "Added: {mod}"]);
  });
  it("Fracturing: nothing takes that one away any more", () => {
    const { state } = done("Fracturing Orb", GLOVES);
    expect(state.item.mods[0]!.qualifier).toBe("Fractured");
    expect(marking("Orb of Annulment", state).options.map(({ blocked }) => blocked)).toEqual(["Fractured: it can't be changed.", ...Array(5).fill(undefined)]);
  });
  it("Divine: the values are ranges, for they aren't known", () => {
    const lines = { "+36(33-41) to maximum Life": "+(33-41) to maximum Life", "Leech 5.88(5-5.9)% of Damage as Mana": "Leech (5-5.9)% of Damage as Mana", "-12(-15--10)% to Fire Resistance": "(-15--10)% to Fire Resistance", "5% increased Light Radius": "5% increased Light Radius" };
    expect(Object.keys(lines).map(unrolled)).toEqual(Object.values(lines));
    expect(done("Divine Orb", GLOVES).state.item.mods.map(({ lines }) => lines)).toEqual(GLOVES.mods.map(({ lines }) => lines.map(unrolled)));
  });
  it("Vaal: nothing more can be done", () => {
    const { state } = done("Vaal Orb", GLOVES);
    expect(state.item.corrupted).toBe(true);
    expect(["Chaos Orb", "Exalted Orb", "Divine Orb"].map((name) => start(name, state).type)).toEqual(["blocked", "blocked", "blocked"]);
  });
  it("a bone: one goes from a full item, and it works once", () => {
    const { state, log } = done("Preserved Rib", GLOVES);
    expect([log.map(({ text }) => text), state.item.mods.length]).toEqual([["Removed: {mod}", "Desecrated: {mod}"], 6]);
    expect(start("Preserved Rib", state).type).toBe("blocked");
    expect(done("Orb of Annulment", state, "Light").state.item.mods.filter(({ qualifier }) => qualifier)).toEqual([]);
    // Where the omen wants a prefix, taking a suffix away is of no use.
    expect(marking("Preserved Rib", GLOVES, "Sinistral Necromancy").options.map(({ blocked }) => !blocked)).toEqual([true, true, true, false, false, false]);
  });
  it("a Forgemark: one for each modifier, which comes back Fractured in its place", () => {
    const { state: { item }, materials } = finished(marking("Scarlet Hide", GLOVES).next([0, 4]));
    expect(materials).toEqual([{ name: "Scarlet Hide", count: 2 }]);
    expect(item.mods.map(({ kind }) => kind)).toEqual(GLOVES.mods.map(({ kind }) => kind));
    expect(item.mods.flatMap(({ qualifier }, place) => (qualifier === "Fractured" ? [place] : []))).toEqual([0, 4]);
    // In whatever order they were marked.
    const iron = finished(marking("Sanguine Iron", DAGGER).next([2, 0])).state.item;
    expect(iron.mods.map(({ kind, qualifier }) => [kind, qualifier])).toEqual([["prefix", "Fractured"], ["prefix", undefined], ["suffix", "Fractured"]]);
    expect(iron.mods[1]).toBe(DAGGER.mods[1]);
  });
  it("sockets: only from what the user said of the item", () => {
    expect(start("Artificer's Orb", GLOVES)).toMatchObject({ type: "blocked", reason: expect.stringContaining("assumptions") });
    const said = { ...fresh(GLOVES), assumptions: { socketLimit: 2, emptySockets: 1, augmentRestrictionsChecked: true } };
    const two = done("Artificer's Orb", said).state;
    const rune = done("Adept Rune", two).state;
    expect([two.item.augmentSockets, two.assumptions.emptySockets, rune.assumptions.emptySockets]).toEqual([2, 2, 1]);
    expect(rune.item.runes).toHaveLength(GLOVES.runes.length + 1);
  });
  it("omens: they change the step, and are used up with it", () => {
    const one = { ...GLOVES, mods: GLOVES.mods.slice(0, 1) };
    const { state, materials } = done("Exalted Orb", one, "Greater Exaltation");
    expect([state.item.mods.length, materials]).toEqual([3, [{ name: "Exalted Orb", count: 1 }, { name: "Omen of Greater Exaltation", count: 1 }]]);
    const sided = start("Exalted Orb", one, "Dextral Exaltation");
    expect(sided.type === "family" && [sided.prefixes.length > 0, sided.suffixes.length > 0]).toEqual([false, true]);
    expect(done("Orb of Annulment", one, "Whittling").materials).toEqual([{ name: "Orb of Annulment", count: 1 }]);
  });
});

describe("any method on any item", () => {
  it("gives a result, or says why it can't", () => {
    for (const item of [GLOVES, NORMAL, SWORD]) for (const method of METHODS) {
      const end = toTheEnd(begin(method, fresh(item)));
      if (end.type === "blocked") expect(end.reason, method.name).toMatch(/\w/);
    }
  }, 30_000);

  it("takes away what was marked, and nothing else", () => {
    const asking = new Set<string>(), takingAll = new Set<string>();
    for (const [label, item] of Object.entries(ITEMS)) {
      const before = item.mods.map(written);
      for (const method of METHODS) {
        if (kindOf(method) === "vaal") continue; // It asks what the corruption did.
        for (const omens of [[], ...methodOmens(method, craftContext(item, modData).itemClass).map(({ name }) => [name])]) {
          const where = [method.name, ...omens, label].join(", ");
          let stage = begin(method, fresh(item), omens);
          // Which modifier is promised comes first, where there are several.
          if (stage.type === "text") stage = stage.next(0);
          if (stage.type !== "mods") {
            const end = toTheEnd(stage);
            if (end.type === "blocked") continue;
            const after = end.state.item.mods.map(written);
            if (before.some((mod) => !after.includes(mod))) takingAll.add(method.name);
            continue;
          }
          asking.add(kindOf(method));
          const { next, options, multiple } = stage;
          const free = options.filter(({ blocked }) => !blocked).map(({ index }) => index);
          const wrong = [[], ...options.filter(({ blocked }) => blocked).map(({ index }) => [index]), ...(!multiple && free.length > 1 ? [free.slice(0, 2)] : [])];
          expect(wrong.filter((marks) => next(marks).type !== "blocked"), where).toEqual([]);
          expect(free.filter((place) => item.mods[place]!.qualifier === "Fractured"), where).toEqual([]);
          for (const place of free) {
            const { item: result } = finished(next([place])).state;
            const after = result.mods.map(written);
            const others = before.filter((_, at) => at !== place);
            // Another in its place, or none.
            expect(after.length === before.length ? after.filter((_, at) => at !== place) : after, where).toEqual(others);
            const { prefixes, suffixes } = affixRoom(result);
            expect(prefixes.used <= prefixes.max && suffixes.used <= suffixes.max, where).toBe(true);
          }
        }
      }
    }
    expect([...takingAll]).toEqual(["Orb of Alchemy"]);
    expect([...asking].sort()).toEqual(["alloy", "annul", "chaos", "desecrate", "emotion", "essence", "fracture", "reforge"]);
  }, 60_000);

  it("tags what it did to the item, as its log tells", () => {
    const by: Record<string, Set<string>> = {};
    const room = { ...SWORD, mods: SWORD.mods.filter(({ kind }) => kind !== "suffix") };
    for (const item of [...Object.values(ITEMS), NORMAL, room, { ...DAGGER, itemLevel: 35 }]) for (const method of METHODS) {
      const status = methodStatus(method, craftContext(item, modData));
      const end = status.state === "yes" && toTheEnd(begin(method, fresh(item)));
      if (!end || end.type === "blocked") continue;
      const mods = end.state.item.mods as SimulatedMod[];
      expect(mods.filter((mod) => !mod.change !== item.mods.includes(mod)), method.name).toEqual([]);
      const added = mods.filter(({ change }) => change === "Added").map(({ lines }) => lines.join(" / "));
      expect(added.sort(), method.name).toEqual(end.log.filter(({ text }) => /^(?:Added|Desecrated|Revealed): /.test(text)).map(({ mod }) => mod!).sort());
      for (const { change } of mods) if (change) (by[change] ??= new Set()).add(method.engine.by === "currency" ? method.engine.currency : method.engine.by);
    }
    expect(Object.fromEntries(Object.entries(by).map(([change, methods]) => [change, [...methods].sort()]))).toEqual({
      Added: ["alch", "aug", "chaos", "desecrate", "exalted", "guaranteed", "reforge", "regal", "transmute"],
      "Fractured in a step": ["fracture"], Rerolled: ["divine"], Upgraded: ["reforge"],
    });
  }, 60_000);
});

describe("what can be marked", () => {
  const refusals = (name: string, item: CopiedItem, ...omens: string[]) => marking(name, item, ...omens).options.map(({ blocked }) => blocked);
  const three = <T>(value: T) => Array<T>(3).fill(value);
  it("goes by the omens, which say why", () => {
    expect(refusals("Chaos Orb", GLOVES, "Sinistral Erasure")).toEqual([...three(undefined), ...three("The active omen only removes a prefix.")]);
    expect(refusals("Orb of Annulment", GLOVES, "Dextral Annulment")).toEqual([...three("The active omen only removes a suffix."), ...three(undefined)]);
    expect(refusals("Orb of Annulment", ITEMS.desecrated, "Light").map((reason) => !reason)).toEqual([false, false, false, false, true, false]);
    expect(refusals("Chaos Orb", GLOVES, "Whittling").filter(Boolean)).toEqual(Array(5).fill("The active omen removes the lowest level modifier."));
  });
  it("is said to be the game's choice only where it is", () => {
    const random = (name: string, ...omens: string[]) => marking(name, GLOVES, ...omens).random;
    expect([random("Chaos Orb"), random("Orb of Annulment"), random("Preserved Rib")]).toEqual(three(true));
    expect([random("Chaos Orb", "Whittling"), random("Scarlet Hide"), random("Bloodvial of Eldra")]).toEqual(three(false));
  });
});

describe("a promised modifier", () => {
  const ESSENCE = "Perfect Essence of Battle"; // A suffix.
  const suffix = (name: string, line: string): Mod => ({ kind: "suffix", name, tags: [], lines: [line] });
  const FULL = { ...DAGGER, mods: [...DAGGER.mods, suffix("of Ease", "9(8-10)% increased Attack Speed"), suffix("of Menace", "12(10-14)% increased Critical Hit Chance")] };
  const NO_ROOM = "The result is a suffix and the suffixes are full: removing a prefix makes no room for it.";

  it("has the side the game's data gives it, or none is told", () => {
    const sidesOf = (method: CraftMethod) => methodTargets(method).map(({ side }) => side);
    for (const method of METHODS) {
      const { engine } = method;
      expect(sidesOf(method), method.name).toEqual(engine.by === "guaranteed" ? engine.essence.targets.map(({ kind }) => kind ?? "unknown") : sidesOf(method).map(() => undefined));
    }
    expect(METHODS.filter((method) => sidesOf(method).includes("unknown")).map(({ name }) => name).sort()).toEqual(["Celestial Alloy", "Essence of Delirium", "Essence of the Abyss", "Transcendent Alloy"]);
  });
  it("needs room there", () => {
    const free = (item: CopiedItem, side: Parameters<typeof freeSlots>[1]) => freeSlots(craftContext(item, modData), side);
    expect([free(DAGGER, "suffix"), free(FULL, "suffix"), free(FULL, "prefix"), free(FULL, "unknown"), free(NORMAL, "suffix")]).toEqual([2, 0, 1, undefined, undefined]);
    expect(free(done("Exalted Orb", DAGGER, "Dextral Exaltation").state.item, "suffix")).toBe(1);
  });
  it("takes the place of any where there is, and is as likely for each", () => {
    const { options, removal, chance } = marking(ESSENCE, DAGGER);
    expect([options.filter(({ blocked }) => blocked), removal, chance]).toEqual([[], undefined, 1 / 3]);
  });
  it("only takes the place of one of its side where there is none, and no chance is told", () => {
    const { options, removal, chance, next } = marking(ESSENCE, FULL);
    expect(options.map(({ blocked }) => blocked)).toEqual([NO_ROOM, NO_ROOM, undefined, undefined, undefined]);
    expect([chance, removal!.vars, removal!.text.includes("%")]).toEqual([undefined, { n: 3 }, false]);
    const { state, log } = finished(next([3]));
    expect([affixRoom(state.item), log.map(({ side }) => side)]).toEqual([{ prefixes: { used: 2, max: 3 }, suffixes: { used: 3, max: 3 } }, [undefined, "suffix"]]);
    // With an omen for that side the odds are those of the currency again; with the other, nothing is left.
    expect(marking(ESSENCE, FULL, "Dextral Crystallisation")).toMatchObject({ removal: undefined, chance: 1 / 3 });
    expect(start(ESSENCE, FULL, "Sinistral Crystallisation")).toEqual({ type: "blocked", reason: NO_ROOM });
  });
  it("only takes the place of its own family where it is there already", () => {
    const { options, random, removal } = marking(ESSENCE, done(ESSENCE, DAGGER).state);
    expect(options.map(({ blocked }) => blocked).sort()).toEqual([...Array(options.length - 1).fill("Another modifier of the same family as the result would stay on the item."), undefined]);
    expect([random, removal!.text]).toEqual([false, "Removes the modifier outlined on the item: removing another one leaves no valid result."]);
  });
  it("makes a Magic item Rare", () => {
    const works = METHODS.filter((method) => method.engine.by === "guaranteed" && methodStatus(method, craftContext(SWORD, modData)).state === "yes");
    const rarities = works.map((method) => toTheEnd(begin(method, fresh(SWORD)))).flatMap((end) => (end.type === "done" ? [end.state.item.rarity] : []));
    expect(new Set(rarities)).toEqual(new Set(["Rare"]));
  });
});

it("only Forgemarks may go on several modifiers", () => {
  expect(["Scarlet Hide", "Chaos Orb"].map((name) => !!marking(name, GLOVES).multiple)).toEqual([true, false]);
});
