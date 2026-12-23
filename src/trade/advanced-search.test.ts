import { describe, expect, it } from "vitest";
import { modData } from "../data/mod-data";
import rareCrossbow from "../item/fixtures/rare-crossbow.txt?raw";
import rareGloves from "../item/fixtures/rare-gloves.txt?raw";
import rareWaystone from "../item/fixtures/rare-waystone.txt?raw";
import official from "../item/fixtures/trade-filters-official.json";
import uniqueBelt from "../item/fixtures/unique-belt.txt?raw";
import { readItem } from "../item/item";
import { activeFilters, buildQuery, checkSort, emptySearch, needsLogin, newGroup, searchFromQuery, setFilter, siteUrl, sortChoices, startFromItem, type AdvancedSearch } from "./advanced-search";
import { buildExchangeQuery, emptyExchange, exchangeSiteUrl } from "./exchange-search";
import { DEFAULT_TRADE_OPTIONS, startRarity } from "./search-options";
import { filterMatches, findNames, findStats, statText, STATS, TRADE_DATA } from "./site-lists";
import { presetPicks, tradeQuery } from "./trade-query";
import { tradeRows } from "./trade-rows";

const LIFE = "explicit.stat_3299347043", MANA = "explicit.stat_1050105434", PASSIVE = "enchant.stat_2954116742|57190";
const inAddress = (url: string) => JSON.parse(new URL(url).searchParams.get("q")!);
/** Some of everything, some of it off. */
function full(): AdvancedSearch {
  const search: AdvancedSearch = {
    ...emptySearch("any"), name: "Beetlebite", type: "Velour Shoes", disc: "legacy", off: ["misc_filters"], sort: { key: `stat.${LIFE}`, dir: "desc" },
    stats: [
      { type: "and", rows: [{ id: LIFE, min: 50 }, { id: MANA, max: 20, disabled: true }] },
      { type: "count", min: 1, max: 2, rows: [{ id: LIFE }, { id: MANA }] },
      { type: "weight2", min: 100, disabled: true, rows: [{ id: LIFE, weight: 2 }] },
      { type: "not", rows: [{ id: PASSIVE }] },
    ],
  };
  setFilter(search, "type_filters", "ilvl", { min: 80, max: 100 });
  setFilter(search, "trade_filters", "price", { min: 1, max: 5, option: "divine" });
  setFilter(search, "trade_filters", "account", { input: "Name#1234" });
  setFilter(search, "misc_filters", "corrupted", { option: "false" });
  return search;
}

describe("the site's own lists", () => {
  it("are whole", () => {
    expect(TRADE_DATA.filters).toEqual(official.result);
    expect(STATS.length).toBeGreaterThan(9000);
    expect(TRADE_DATA.exchange.flatMap(({ entries }) => entries).length).toBeGreaterThan(600);
  });
  it("have modifiers to find by their words, whatever the number", () => {
    expect(findStats("+50 to maximum life", "Explicit").found[0]).toMatchObject({ id: LIFE, group: "Explicit" });
    expect(findStats("empty prefix").found[0]!.id).toBe("pseudo.pseudo_number_of_empty_prefix_mods");
    // A group can be seen whole; everything can't.
    expect(findStats("", "Pseudo", 1000).total).toBe(STATS.filter(({ group }) => group === "Pseudo").length);
    expect(findStats("  ")).toEqual({ found: [], total: 0 });
  });
  it("have names to find: Uniques, bases, and old versions", () => {
    const first = (words: string) => findNames(words).found[0];
    expect([first("headhunter"), first("gold ring"), first("beetlebite legacy")]).toMatchObject([{ name: "Headhunter" }, { name: "", type: "Gold Ring" }, { disc: "legacy" }]);
  });
  it("have filters to find by their name in English, or as shown", () => {
    const section = TRADE_DATA.filters.find(({ id }) => id === "equipment_filters")!;
    const evasion = section.filters.find(({ id }) => id === "ev")!;
    const matches = (words: string) => filterMatches(section, evasion, words, (text) => (text === evasion.text ? "Evasão" : text));
    expect(["evasão", "evasion", "armadura"].map(matches)).toEqual([true, true, false]);
  });
});

describe("the query", () => {
  const NOTHING = { query: { status: { option: "securable" }, stats: [{ type: "and", filters: [] }] }, sort: { price: "asc" } };
  it("only has what is asked and on", () => {
    expect(buildQuery(emptySearch("securable"))).toEqual(NOTHING);
    const row = (id: string, value = {}) => ({ id, value, disabled: false });
    expect(buildQuery(full())).toEqual({
      query: {
        status: { option: "any" }, name: { option: "Beetlebite", discriminator: "legacy" }, type: "Velour Shoes",
        stats: [
          { type: "and", filters: [row(LIFE, { min: 50 })] }, { type: "count", value: { min: 1, max: 2 }, filters: [row(LIFE), row(MANA)] },
          { type: "weight2", value: { min: 100 }, disabled: true, filters: [] }, { type: "not", filters: [row(PASSIVE)] },
        ],
        filters: { type_filters: { filters: { ilvl: { min: 80, max: 100 } } }, trade_filters: { filters: { account: { input: "Name#1234" }, price: { min: 1, max: 5, option: "divine" } } } },
      },
      sort: { [`stat.${LIFE}`]: "desc" },
    });
  });
  it("has no filter left empty", () => {
    const search = emptySearch("securable");
    setFilter(search, "type_filters", "ilvl", { min: 80 });
    setFilter(search, "type_filters", "ilvl", { min: undefined });
    setFilter(search, "misc_filters", "corrupted", { option: "" });
    expect([buildQuery(search), activeFilters(search)]).toEqual([NOTHING, []]);
  });
  it("has free words as the site does", () => {
    expect(buildQuery({ ...emptySearch(), term: " headhunter " }).query.term).toBe("headhunter");
  });
  it("opens on the site with what is off too, and can be read back", () => {
    const sent = inAddress(siteUrl(full(), "Standard"));
    expect(sent).toEqual(buildQuery(full(), true));
    expect(sent.query.filters.misc_filters).toEqual({ disabled: true, filters: { corrupted: { option: "false" } } });
    expect(sent.query.stats[0].filters[1]).toEqual({ id: MANA, value: { max: 20 }, disabled: true });
    expect(searchFromQuery(sent)).toEqual(full());
  });
  it("leaves what is off out of an address that would be too long", () => {
    const search = emptySearch();
    search.stats[0]!.rows = [{ id: LIFE, min: 5 }, ...Array(80).fill({ id: MANA, min: 5, disabled: true })];
    expect(inAddress(siteUrl(search, "Standard"))).toEqual(buildQuery(search));
  });
});

it("what is asked is listed, each to be taken out", () => {
  const search = full();
  const listed = activeFilters(search);
  expect(listed.map(({ key }) => key)).toEqual(["name", "type_filters.ilvl", "misc_filters.corrupted", "trade_filters.account", "trade_filters.price", "stat.0.0", "stat.1.0", "stat.1.1", "stat.2.0", "stat.3.0"]);
  expect(listed.find(({ key }) => key.endsWith("corrupted"))!.off).toBe(true);
  expect(listed.find(({ key }) => key.endsWith("price"))!.value).toBe("1–5 Divine Orb");
  for (let left = listed.length; left > 0; left--) {
    activeFilters(search)[0]!.clear(search);
    expect(activeFilters(search)).toHaveLength(left - 1);
  }
  expect(buildQuery(search, true).query).toMatchObject({ stats: expect.any(Array) });
  expect(buildQuery(search, true).query.filters).toBeUndefined();
});

it("the order can only be by what is asked", () => {
  const search = full();
  const keys = () => sortChoices(search).map(({ key }) => key);
  expect(keys()).toEqual(expect.arrayContaining(["price", "indexed", "ilvl", `stat.${LIFE}`]));
  expect([keys().includes("statgroup.2"), needsLogin(search)]).toEqual([false, false]);
  search.stats[2]!.disabled = false;
  expect([keys().includes("statgroup.2"), needsLogin(search)]).toEqual([true, true]);
  search.stats = [newGroup()];
  checkSort(search);
  expect(search.sort).toEqual({ key: "price", dir: "asc" });
});

it("starts from a copied item as its price check does, with the other modifiers there but off", () => {
  for (const copy of [rareGloves, rareCrossbow, rareWaystone, uniqueBelt]) {
    const item = readItem(copy)!;
    const options = { ...DEFAULT_TRADE_OPTIONS, rarity: startRarity(item, "none") };
    const found = tradeRows(item, modData), picks = presetPicks(found, "similar", options);
    const { search, hints } = startFromItem(item, modData);
    expect(buildQuery(search)).toEqual(tradeQuery(found, picks, options, item));
    const unticked = found.rows.filter(({ key, target }) => target.kind === "stat" && !picks[key]?.checked);
    expect(search.stats[0]!.rows.filter(({ disabled }) => disabled)).toHaveLength(unticked.length);
    expect(search.stats.flatMap(({ rows }) => rows).filter(({ id }) => statText(id) === id)).toEqual([]);
    expect(hints["type_filters.ilvl"]).toBe(item.itemLevel);
  }
});

it("the exchange asks for what is wanted, against the usual currencies unless told", () => {
  const search = { ...emptyExchange("online"), want: ["divine"] };
  expect(buildExchangeQuery(search)).toEqual({ query: { status: { option: "online" }, have: ["exalted", "divine", "chaos"], want: ["divine"] }, sort: { have: "asc" }, engine: "new" });
  const more = { ...search, have: ["exalted"], minimum: 5, fulfillable: true, account: " Name#1234 ", collapse: true };
  expect(buildExchangeQuery(more).query).toEqual({ status: { option: "online" }, have: ["exalted"], want: ["divine"], minimum: 5, fulfillable: true, account: "Name#1234", collapse: true });
  expect(inAddress(exchangeSiteUrl(more, "Standard")).exchange).toEqual(buildExchangeQuery(more).query);
});
