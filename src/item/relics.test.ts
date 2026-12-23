// Relics, of the Trial of the Sekhemas. No copy of a real one was at hand: the fixtures are written as the game writes its
// other items. The magic one has what a player reported; the lines of the unique one may not be its own.
import { describe, expect, it } from "vitest";
import { modData } from "../data/mod-data";
import { tradeSearch } from "../trade/trade-query";
import magicRelic from "./fixtures/magic-relic.txt?raw";
import magicSword from "./fixtures/magic-sword.txt?raw";
import normalRelic from "./fixtures/normal-relic.txt?raw";
import rareBoots from "./fixtures/rare-boots.txt?raw";
import uniqueRelic from "./fixtures/unique-relic.txt?raw";
import { scoreSkipped } from "./gear-score";
import { gearSlotsFor } from "./gear-slots";
import { canBeRare, readItem, type CopiedItem } from "./item";
import { currentModTiers, isRelic } from "./pools";
import { modTypes, ruleFamilies } from "./tier-rules";

const MAGIC = readItem(magicRelic)!;
interface Asked { name?: string; type?: string; stats: { filters: { id: string; value: { min?: number; max?: number } }[] }[]; filters: { type_filters: { filters: { category?: { option: string } } } } }
function asked(from: CopiedItem | string, options: Parameters<typeof tradeSearch>[2] = {}) {
  const { query, found } = tradeSearch(typeof from === "string" ? readItem(from)! : from, modData, options);
  const inside = (query as { query: Asked }).query;
  return { found, name: inside.name, type: inside.type, category: inside.filters.type_filters.filters.category?.option, stats: inside.stats[0]!.filters };
}

describe("a relic", () => {
  it("is searched among relics, by the relics' own modifiers", () => {
    const { found, type, category, stats } = asked(MAGIC, { tickTier: 2 });
    expect([found.base, found.unknown, type, category]).toEqual(["Urn Relic", [], undefined, "sanctum.relic"]);
    // Boots have a movement speed too, which is another one to the site.
    expect(stats.map(({ id, value }) => [id, value.min])).toEqual([["sanctum.stat_1416455556", 6], ["sanctum.stat_231205265", 14]]);
    expect(found.rows.map(({ tier, range }) => [tier, range])).toEqual([[2, [5, 6]], [1, [11, 15]]]);
  });
  it("is searched by its base when asked, and a unique one by its name", () => {
    expect([asked(MAGIC, { sameBase: true }).type, asked(normalRelic, { sameBase: true }).type]).toEqual(["Urn Relic", "Tapestry Relic"]);
    const { name, type, found } = asked(uniqueRelic);
    expect([name, type, found.unknown, found.rows.filter(({ target }) => !target.id.startsWith("sanctum.stat_"))]).toEqual(["The Changing Seasons", "Seal Relic", [], []]);
  });
  it("has tiers", () => {
    const [speed, water] = currentModTiers(MAGIC, modData);
    expect([speed!.length, water!.length]).toEqual([3, 4]);
    expect(speed![1]).toMatchObject({ name: "Swift", level: 55, text: "(5-6)% increased Movement Speed" });
  });
  it("asks for at most what is reduced", () => {
    const line = "Monsters have 14(11-15)% chance to drop double Sacred Water";
    expect(magicRelic).toContain(line);
    expect(asked(magicRelic.replace(line, "Monsters deal 8(7-9)% reduced Damage")).stats[1]).toMatchObject({ id: "sanctum.stat_1890519597", value: { max: -8 } });
  });
  it("is no gear: nothing compares it, scores it or colours it", () => {
    expect([isRelic(MAGIC, modData), canBeRare(MAGIC), scoreSkipped(MAGIC, [])]).toEqual([true, false, true]);
    expect([gearSlotsFor(MAGIC.itemClass), modTypes(MAGIC, modData)]).toEqual([[], [undefined, undefined]]);
    expect(ruleFamilies(modData).filter(({ type }) => /sacred water|honour/.test(type))).toEqual([]);
  });
});

it("the site has every modifier a relic can have, and the data every relic", () => {
  const bases = Object.entries(modData.bases).flatMap(([name, { domain }]) => (domain === "sanctum_relic" ? [name] : []));
  expect(bases.sort()).toEqual(["Amphora Relic", "Coffer Relic", "Incense Relic", "Seal Relic", "Tapestry Relic", "Urn Relic", "Vase Relic"]);
  const mods = modData.mods.filter(({ domain }) => domain === "sanctum_relic").map(({ name, text }) => ({ kind: "prefix" as const, name, tags: [], lines: text.split("\n") }));
  expect(mods.length).toBeGreaterThan(100);
  expect(asked({ ...MAGIC, mods }).found.unknown).toEqual([]);
});

describe("an item of a base Garimpo doesn't know", () => {
  const sword = magicSword.replace("Saw Blade", "Newbase");
  it("is searched by its type, for its name isn't its base", () => {
    for (const sameBase of [false, true]) {
      const { found, type, category } = asked(sword, { sameBase });
      expect([found.resolved, found.searchable, type, category]).toEqual([false, true, undefined, "weapon.twosword"]);
    }
  });
  it("isn't searched when its type is new as well", () => {
    const { found, type } = asked(sword.replace("Two Hand Swords", "Newthings"));
    expect([found.resolved, found.searchable, type]).toEqual([false, false, undefined]);
  });
  it("is searched by that base when it isn't Magic: the copy has it alone", () => {
    expect(asked("Item Class: Newthings\nRarity: Normal\nSuperior New Base\n--------\nItem Level: 10").type).toBe("New Base");
  });
  it("is another case than those it knows", () => {
    const { found, category, stats } = asked(rareBoots);
    expect([found.resolved, found.searchable, category]).toEqual([true, true, "armour.boots"]);
    expect(stats.filter(({ id }) => id.startsWith("sanctum."))).toEqual([]);
  });
});
