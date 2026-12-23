import { describe, expect, it, vi } from "vitest";
import { baseQueries, createMarketPrices, exceptionalBases, lowestPrice, uniqueQuery } from "./base-prices";
import type { ScreenLine } from "../ground/screen-read";

const bases = { "Adorned Coat": { itemClass: "Body Armour" }, "Slink Boots": { itemClass: "Boots" }, "Heavy Belt": { itemClass: "Belt" } };
const line = (text: string, x = 0, y = 0): ScreenLine => ({ text, x, y, width: text.length * 10, height: 20 });
const units = { exalted: 1, divine: 300, chaos: 10 };
const listing = (amount: number, currency = "exalted", seller = `s${amount}${currency}`) => ({ listing: { account: { name: seller }, price: { amount, currency } } });

describe("exceptionalBases", () => {
  it("finds the base in the label, as the game writes it", () => {
    expect(exceptionalBases([line("EXCEPTIONAL ADORNED COAT", 299, 246)], bases)).toMatchObject([{ base: "Adorned Coat", x: 299, y: 246 }]);
  });
  it("leaves out ordinary bases, and those without sockets nor quality", () => {
    expect(exceptionalBases([line("Adorned Coat"), line("Superior Adorned Coat", 0, 40), line("Exceptional Heavy Belt", 0, 80), line("Sells an Exceptional Adorned Coat to you", 0, 120)], bases)).toEqual([]);
  });
});

describe("baseQueries", () => {
  it("asks for one socket more than usual, or for quality over 20%", () => {
    const [sockets, quality] = baseQueries("Adorned Coat", "Body Armour") as any[];
    expect(sockets.query).toMatchObject({ type: "Adorned Coat", status: { option: "securable" }, filters: { type_filters: { filters: { rarity: { option: "normal" } } }, equipment_filters: { filters: { rune_sockets: { min: 3 } } } } });
    expect(quality.query.filters.type_filters.filters).toEqual({ rarity: { option: "normal" }, quality: { min: 21 } });
    expect(sockets.sort).toEqual({ price: "asc" });
    expect((baseQueries("Slink Boots", "Boots")[0] as any).query.filters.equipment_filters.filters.rune_sockets).toEqual({ min: 2 });
  });
});

describe("uniqueQuery", () => {
  it("asks for that unique, bought at once, cheapest first", () => {
    expect(uniqueQuery("Headhunter", "Heavy Belt")).toMatchObject({ query: { name: "Headhunter", type: "Heavy Belt", status: { option: "securable" } }, sort: { price: "asc" } });
  });
});

describe("lowestPrice", () => {
  it("is the lowest price once converted", () => {
    expect(lowestPrice([listing(5), listing(4, "chaos"), listing(1, "divine")], units)).toBe(5);
    expect(lowestPrice([listing(500), listing(1, "divine")], units)).toBe(300);
  });
  it("knows nothing without a price it can read", () => {
    expect(lowestPrice([listing(3, "mirror"), listing(0), null, {}], units)).toBeUndefined();
  });
});

describe("createMarketPrices", () => {
  const queries = baseQueries("Adorned Coat", "Body Armour");
  const setup = (results: Record<string, unknown[]>) => {
    const search = vi.fn(async (_league: string, query: any) => ({ id: "q", result: query.query.filters.equipment_filters ? ["sockets"] : ["quality"] }));
    const fetch = vi.fn(async (_id: string, ids: string[]) => results[ids[0]]);
    let now = 0;
    return { search, tick: (ms: number) => (now += ms), prices: createMarketPrices({ search, fetch, now: () => now }) };
  };
  it("keeps the lowest of the searches, and asks again only after 15 minutes", async () => {
    const s = setup({ sockets: [listing(200)], quality: [listing(90)] });
    expect(await s.prices(queries, "L", units)).toBe(90);
    expect(await s.prices(queries, "L", units)).toBe(90);
    expect(s.search).toHaveBeenCalledTimes(2);
    s.tick(16 * 60_000);
    await s.prices(queries, "L", units);
    expect(s.search).toHaveBeenCalledTimes(4);
  });
  it("doesn't keep a failure (the site's limits)", async () => {
    const s = setup({ sockets: [listing(200)], quality: [listing(90)] });
    s.search.mockRejectedValueOnce("wait:10");
    await expect(s.prices(queries, "L", units)).rejects.toBe("wait:10");
    expect(await s.prices(queries, "L", units)).toBe(90);
  });
});
