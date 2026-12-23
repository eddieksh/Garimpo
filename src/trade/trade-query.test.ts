import { describe, expect, it } from "vitest";
import { modData } from "../data/mod-data";
import rareCrossbow from "../item/fixtures/rare-crossbow.txt?raw";
import rareGloves from "../item/fixtures/rare-gloves.txt?raw";
import uniqueBelt from "../item/fixtures/unique-belt.txt?raw";
import uniqueBody from "../item/fixtures/unique-body.txt?raw";
import { readItem, type CopiedItem } from "../item/item";
import { DEFAULT_TRADE_OPTIONS, type TradeOptions } from "./search-options";
import { presetPicks, tradeQuery, tradeSearch, tradeUrl } from "./trade-query";
import { tradeRows } from "./trade-rows";

const GLOVES = readItem(rareGloves)!, CROSSBOW = readItem(rareCrossbow)!;
/** Said here, whatever a new user starts with. */
const from90 = (options: Partial<TradeOptions> = {}): TradeOptions => ({ ...DEFAULT_TRADE_OPTIONS, minPercent: 90, ...options });
const inside = (query: object) => (query as { query: Record<string, any> }).query;
const asked = (item: CopiedItem, options: Partial<TradeOptions> = {}) => inside(tradeSearch(item, modData, options).query);
/** In "Type": the category, the rarity, the item level. */
const typeOf = (query: Record<string, any>) => query.filters.type_filters.filters;

describe("the search of an item", () => {
  it("is of its type, by its defences and totals, from sellers to buy at once", () => {
    const query = asked(GLOVES, from90());
    expect([query.type, query.status, typeOf(query).category]).toEqual([undefined, { option: "securable" }, { option: "armour.gloves" }]);
    expect(query.filters.equipment_filters.filters).toEqual({ ev: { min: 361 }, es: { min: 114 } });
    expect(query.stats[0].filters).toContainEqual({ id: "pseudo.pseudo_total_life", value: { min: 32 }, disabled: false });
  });
  it("can be of its base alone", () => {
    const found = tradeRows(GLOVES, modData), options = from90({ sameBase: true, saleType: "any" });
    const query = inside(tradeQuery(found, presetPicks(found, "base", options), options, GLOVES));
    expect([query.type, query.status.option, query.stats[0].filters]).toEqual(["Utility Wraps", "any", []]);
  });
  it("asks for a negative modifier no lower than it is", () => {
    const text = rareGloves.replace("+24(21-25)% to Fire Resistance", "-13(-15--10)% to Fire Resistance");
    const found = tradeRows(readItem(text)!, modData);
    const { key, value, range } = found.rows.find(({ label }) => label.startsWith("-13"))!;
    expect([value, range]).toEqual([-13, [-15, -10]]);
    const { min, max } = presetPicks(found, "similar", from90({ minPercent: 100 }))[key]!;
    expect([min, max]).toEqual([-13, undefined]);
  });
  it("opens on the site, in its league", () => {
    const { query } = tradeSearch(GLOVES, modData);
    const url = new URL(tradeUrl(query, "Conquerors of Wraeclast"));
    expect(url.origin + url.pathname).toBe("https://www.pathofexile.com/trade2/search/poe2/Conquerors%20of%20Wraeclast");
    expect(JSON.parse(url.searchParams.get("q")!)).toEqual(JSON.parse(JSON.stringify(query)));
  });
});

describe("what else it can ask", () => {
  it("a level the character has", () => {
    expect(CROSSBOW.requiredLevel).toBe(75);
    expect(readItem(rareGloves.replace("Requires: Level 61, 42 Dex, 42 Int", "Requirements:\nLevel: 61\nDex: 42"))!.requiredLevel).toBe(61);
    expect(asked(CROSSBOW).filters.req_filters).toBeUndefined();
    expect(asked(CROSSBOW, { maxRequiredLevel: 68 }).filters.req_filters).toEqual({ filters: { lvl: { max: 68 } } });
  });
  it("an item level, which is another thing, and only one there can be", () => {
    const query = asked(CROSSBOW, { minItemLevel: 81, maxRequiredLevel: 73 });
    expect([typeOf(query).ilvl, query.filters.req_filters.filters.lvl]).toEqual([{ min: 81 }, { max: 73 }]);
    for (const minItemLevel of [undefined, NaN, 0, -1, 1.5, 101, Infinity]) expect(typeOf(asked(CROSSBOW, { minItemLevel })).ilvl).toBeUndefined();
  });
  it("a rarity: any but Unique, unless told", () => {
    const magic = { ...readItem(uniqueBelt)!, rarity: "Magic", name: "" };
    const found = tradeRows(magic, modData);
    const rarity = (rarity?: TradeOptions["rarity"]) => typeOf(inside(tradeQuery(found, {}, { ...DEFAULT_TRADE_OPTIONS, rarity }, magic))).rarity.option;
    expect([rarity(), rarity("any"), rarity("rare")]).toEqual(["nonunique", "nonunique", "rare"]);
    expect([typeOf(asked(magic)).rarity.option, typeOf(asked(magic, { rarityFilter: "item" })).rarity.option]).toEqual(["nonunique", "magic"]);
  });
});

it("of a Unique, the lines that vary are ticked, or all, or none, but never its runes or its skill", () => {
  const found = tradeRows(readItem(uniqueBody)!, modData);
  const ticked = (uniqueTicks?: TradeOptions["uniqueTicks"]) => {
    const picks = presetPicks(found, "similar", from90(uniqueTicks && { uniqueTicks }));
    return found.rows.filter(({ key }) => picks[key]!.checked);
  };
  expect(ticked().map(({ label }) => label)).toEqual(["Evasion Rating", "Energy Shield", "+24(23-29)% to Chaos Resistance"]);
  expect(ticked("none")).toEqual([]);
  expect(ticked("all").map(({ label }) => label)).toContain("Curses you inflict have infinite Duration — Unscalable Value");
  expect(ticked("all").filter(({ group }) => group === "rune" || group === "skill")).toEqual([]);
});
