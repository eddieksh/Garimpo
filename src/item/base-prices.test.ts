import { describe, expect, it, vi } from "vitest";
import { baseQueries, createBasePrices, exceptionalBases, floorPrice } from "./base-prices";
import type { ScreenLine } from "./screen-read";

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

describe("floorPrice", () => {
  it("takes the middle of the five cheapest, not the odd bait", () => {
    expect(floorPrice([listing(1), listing(80), listing(100), listing(110), listing(120), listing(900)], units)).toBe(100);
  });
  it("counts each seller once and converts the currencies", () => {
    expect(floorPrice([listing(5, "exalted", "a"), listing(6, "exalted", "a"), listing(7, "exalted", "a"), listing(4, "chaos", "b"), listing(1, "divine", "c")], units)).toBe(40);
  });
  it("knows nothing without a price it can read", () => {
    expect(floorPrice([listing(3, "mirror"), null, {}], units)).toBeUndefined();
  });
});

describe("createBasePrices", () => {
  const setup = (results: Record<string, unknown[]>) => {
    const search = vi.fn(async (_league: string, query: any) => ({ id: "q", result: query.query.filters.equipment_filters ? ["sockets"] : ["quality"] }));
    const fetch = vi.fn(async (_id: string, ids: string[]) => results[ids[0]]);
    let now = 0;
    return { search, fetch, tick: (ms: number) => (now += ms), prices: createBasePrices({ search, fetch, now: () => now }) };
  };
  it("keeps the lower of the two, and asks again only after an hour", async () => {
    const s = setup({ sockets: [listing(200)], quality: [listing(90)] });
    expect(await s.prices("Adorned Coat", "Body Armour", "L", units)).toBe(90);
    expect(await s.prices("Adorned Coat", "Body Armour", "L", units)).toBe(90);
    expect(s.search).toHaveBeenCalledTimes(2);
    s.tick(61 * 60_000);
    await s.prices("Adorned Coat", "Body Armour", "L", units);
    expect(s.search).toHaveBeenCalledTimes(4);
  });
  it("doesn't keep a failure (the site's limits)", async () => {
    const s = setup({ sockets: [listing(200)], quality: [listing(90)] });
    s.search.mockRejectedValueOnce("wait:10");
    await expect(s.prices("Adorned Coat", "Body Armour", "L", units)).rejects.toBe("wait:10");
    expect(await s.prices("Adorned Coat", "Body Armour", "L", units)).toBe(90);
  });
});
