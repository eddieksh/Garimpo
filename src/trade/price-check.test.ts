import { expect, it } from "vitest";
import gloves from "../item/fixtures/rare-gloves.txt?raw";
import official from "../item/fixtures/trade-filters-official.json";
import { readItem } from "../item/item";
import { bySeller, freeAffixes, LISTED, looksPriceFixed, noFilters, possibleUniques, priceRange, priceNote, notedPrice, ownPriceSays, withFilters } from "./price-check";
import { canPriceCheck } from "./trade-query";
import { modData } from "../data/mod-data";
import { tradeSearch } from "./trade-query";
import type { Listing } from "./trade-listing";
import type { UniqueSnapshot } from "../market/unique-prices";

const full = readItem(gloves)!;
const boots = { ...full, mods: full.mods.slice(0, 4) };
const query = (item = full) => tradeSearch(item, modData).query as any;
const listing = (account: string, amount: number, currency = "divine"): Listing => ({ id: `${account}${amount}`, amount, currency, seller: account, account, indexed: "" });

it("the listing ages are ones the trade site knows", () => {
  const groups = official as unknown as { result?: any[] } | any[];
  const all = (Array.isArray(groups) ? groups : groups.result!).flatMap((g: any) => g.filters ?? []);
  const known = all.find((f: any) => f.id === "indexed").option.options.map((o: any) => o.id);
  expect(LISTED.filter((l) => l.id && !known.includes(l.id))).toEqual([]);
});

it("free prefixes and suffixes, only where a modifier could still be added", () => {
  expect(freeAffixes(full)).toEqual({ prefixes: 0, suffixes: 0 });
  expect(freeAffixes(boots)).toEqual({ prefixes: 0, suffixes: 2 });
  expect(freeAffixes({ ...boots, corrupted: true }).suffixes).toBe(0);
  expect(freeAffixes({ ...boots, isAdvancedCopy: false }).suffixes).toBe(0);
});

it("adds each filter to the search and keeps its own", () => {
  const source = query();
  const before = JSON.stringify(source);
  const made = withFilters(source, { listed: "3days", sameState: true, minQuality: 20, minSockets: 2, freePrefixes: 1, freeSuffixes: 2 }, full) as any;
  const f = made.query.filters;
  expect(f.trade_filters.filters).toEqual({ collapse: { option: "true" }, indexed: { option: "3days" } });
  expect(f.misc_filters.filters).toEqual({ corrupted: { option: "false" }, mirrored: { option: "false" }, sanctified: { option: "false" } });
  expect(f.type_filters.filters.quality).toEqual({ min: 20 });
  expect(f.type_filters.filters.category).toEqual(source.query.filters.type_filters.filters.category);
  expect(f.equipment_filters.filters.rune_sockets).toEqual({ min: 2 });
  expect(made.query.stats.length).toBe(source.query.stats.length + 1);
  expect(made.query.stats[made.query.stats.length - 1].filters.map((x: any) => [x.id, x.value.min])).toEqual([
    ["pseudo.pseudo_number_of_empty_prefix_mods", 1], ["pseudo.pseudo_number_of_empty_suffix_mods", 2],
  ]);
  expect(JSON.stringify(source)).toBe(before);
});

it("any state, and an item already mirrored", () => {
  expect((withFilters(query(), { ...noFilters(), sameState: false }, full) as any).query.filters.misc_filters.filters).toEqual({});
  const mirrored = { ...full, mirrored: true };
  expect((withFilters(query(mirrored), noFilters(), mirrored) as any).query.filters.misc_filters.filters.mirrored).toBeUndefined();
});

it("an unidentified unique: every unique of its base in this league, dearest first", () => {
  const belt = readItem("Item Class: Belts\nRarity: Unique\nHeavy Belt\n--------\nItem Level: 80\n--------\nUnidentified")!;
  const unique = (name: string, base: string, exalted: number) => ({ name, base, exalted, change: 0, days: [], listings: 9, page: "" });
  const snapshot: UniqueSnapshot = { league: "L", fetchedAt: 0, items: [unique("Ryslatha's Coil", "Heavy Belt", 5), unique("Headhunter", "Heavy Belt", 900), unique("Other", "Wide Belt", 1)] };
  expect(canPriceCheck(belt)).toBe(true);
  expect(canPriceCheck({ ...belt, rarity: "Rare" })).toBe(false);
  expect(possibleUniques(belt, "Heavy Belt", snapshot, "L").map((u) => u.name)).toEqual(["Headhunter", "Ryslatha's Coil"]);
  expect(possibleUniques(belt, "Heavy Belt", snapshot, "Another")).toEqual([]);
  expect(possibleUniques({ ...belt, unidentified: false, name: "Headhunter" }, "Heavy Belt", snapshot, "L")).toEqual([]);
  const named = tradeSearch({ ...belt, name: "Headhunter" }, modData).query as any;
  expect([named.query.name, named.query.type]).toEqual(["Headhunter", "Heavy Belt"]);
});

it("a Corrupted item: any state at first, only Corrupted ones when asked", () => {
  const item = { ...full, corrupted: true };
  const state = (sameState?: boolean) => (withFilters(query(item), { ...noFilters(), sameState }, item) as any).query.filters.misc_filters?.filters.corrupted;
  expect([state(), state(true)]).toEqual([undefined, { option: "true" }]);
});

it("the cheapest price and the middle of the ten cheapest, in Exalted, whatever the currency", () => {
  const units = { exalted: 2, divine: 400, chaos: 10 };
  const range = priceRange([listing("a", 1), listing("b", 50, "exalted"), listing("c", 40, "exalted"), listing("d", 20, "chaos"), listing("e", 9, "aug")], units);
  expect(range).toEqual({ low: 40, typical: 75, of: 4 });
  expect(priceRange([listing("a", 1), listing("b", 2)], units)).toBeUndefined();
});

it("the note to sell it: whole orbs, in Divine Orbs when that is the price", () => {
  expect([2010, 1000, 620, 35.4, 0.2].map((v) => priceNote(v, 400))).toEqual(["~b/o 5 divine", "~b/o 1000 exalted", "~b/o 620 exalted", "~b/o 35 exalted", undefined]);
  expect(priceNote(500, undefined)).toBe("~b/o 500 exalted");
});

it("the item's own price, read from its note and compared", () => {
  const units = { exalted: 2, divine: 800 };
  expect(["~b/o 5 divine", "~price 3/2 divine", "~b/o 10 mirror", "for sale", undefined].map((n) => notedPrice(n, units))).toEqual([2000, 600, undefined, undefined, undefined]);
  expect(readItem(`${gloves}\n--------\nNote: ~b/o 5 divine`)!.note).toBe("~b/o 5 divine");
  expect([50, 100, 200].map((v) => ownPriceSays(v, { low: 80, typical: 110 }))).toEqual(["cheaper than every offer", "in line with the offers", "above the typical price"]);
});

it("one line per seller and price", () => {
  const lines = bySeller([listing("a", 1), listing("a", 1), listing("b", 1), listing("a", 2), listing("a", 1), listing("", 1), listing("", 1)]);
  expect(lines.map((l) => [l.account, l.amount, l.times])).toEqual([["a", 1, 3], ["b", 1, 1], ["a", 2, 1], ["", 1, 1], ["", 1, 1]]);
});

it("warns when hardly any price is in a usual currency", () => {
  const some = (n: number, currency: string) => Array.from({ length: n }, (_, i) => listing(`${currency}${i}`, 1, currency));
  expect(looksPriceFixed([...some(8, "aug"), ...some(2, "exalted")])).toBe(true);
  expect(looksPriceFixed([...some(5, "aug"), ...some(5, "divine")])).toBe(false);
  expect(looksPriceFixed(some(4, "aug"))).toBe(false);
});
