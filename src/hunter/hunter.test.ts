import { describe, expect, it } from "vitest";
import { currencyValue, judge, limitOf, toHunt, watchQuery, type HunterWatch } from "./hunter";
import { readUniques, type UniqueSnapshot } from "../market/unique-prices";
import type { Listing } from "../trade/offers";

// As poe.ninja answered on 2026-12-22 (Conquerors of Wraeclast).
const ACCESSORIES = {
  core: { primary: "divine", rates: { exalted: 302.7, chaos: 26.87 } },
  lines: [
    { name: "Headhunter", baseType: "Heavy Belt", detailsId: "headhunter-heavy-belt", primaryValue: 348, listingCount: 238, sparkLine: { totalChange: 9.85, data: [0, 9.85] } },
    { name: "Waistgate", baseType: "Heavy Belt", primaryValue: 0.0033, listingCount: 900 },
    { name: "Waistgate", baseType: "Runemastered Heavy Belt", primaryValue: 0.7444, listingCount: 40 },
    { name: "The Gnashing Sash", baseType: "Wide Belt", primaryValue: 1687, listingCount: 4 },
  ],
};
const snapshot: UniqueSnapshot = { league: "L", fetchedAt: 0, items: readUniques(ACCESSORIES, "unique-accessories") };
const watch = (name: string, base: string, more: Partial<HunterWatch> = {}): HunterWatch => ({ id: "w", kind: "unique", name, base, enabled: true, ...more });
const headhunter = watch("Headhunter", "Heavy Belt");
const listing = (more: Partial<Listing> = {}): Listing => ({ id: "x1", amount: 5, currency: "exalted", seller: "Tarn", account: "Tarn#1234", indexed: "", hideoutToken: "ticket", ...more });
const RATES: Record<string, number> = { exalted: 1, divine: 302.7, chaos: 11.3 };
const value = (id: string) => RATES[id];

describe("the price limit of a watch", () => {
  it("is the market less the discount", () => {
    const limit = limitOf(headhunter, 50, snapshot)!;
    expect(limit.market).toBeCloseTo(105339.6);
    expect(limit.top).toBeCloseTo(52669.8);
    expect(limitOf({ ...headhunter, discount: 80 }, 50, snapshot)!.top).toBeCloseTo(21067.92);
  });
  it("knows the same unique on another base for another item", () => {
    expect(limitOf(watch("Waistgate", "Heavy Belt"), 50, snapshot)!.market).toBeCloseTo(0.99891);
    expect(limitOf(watch("Waistgate", "Runemastered Heavy Belt"), 50, snapshot)!.market).toBeCloseTo(225.32988);
  });
  it("is unknown without a market price, unless the user gave one", () => {
    expect(limitOf(watch("Unknown", "Heavy Belt"), 50, snapshot)).toBeUndefined();
    expect(limitOf(headhunter, 50, null)).toBeUndefined();
    expect(limitOf({ ...headhunter, maxExalted: 100 }, 50, null)).toEqual({ top: 100, market: undefined, shaky: false });
    expect(limitOf({ id: "s", kind: "search", name: "My ring", base: "", enabled: true }, 50, snapshot)).toBeUndefined();
  });
  it("says when the price rests on few copies", () => {
    expect(limitOf(watch("The Gnashing Sash", "Wide Belt"), 50, snapshot)!.shaky).toBe(true);
  });
});

describe("the search of a watch", () => {
  it("asks for Instant Buyout under the top price, a little wider", () => {
    expect(watchQuery(headhunter, limitOf(headhunter, 50, snapshot)!)).toEqual({
      query: {
        name: "Headhunter", type: "Heavy Belt", stats: [{ type: "and", filters: [] }], status: { option: "securable" },
        filters: { trade_filters: { filters: { price: { max: 70000 } } } },
      },
      sort: { price: "asc" },
    });
  });
  it("stays the same while the market moves a little", () => {
    const at = (top: number) => JSON.stringify(watchQuery(headhunter, { top, shaky: false }));
    expect(at(50000)).toBe(at(53000));
    expect(at(50000)).not.toBe(at(70000));
  });
  it("keeps a saved search's filters", () => {
    const query = { query: { status: { option: "any" }, stats: [], filters: { type_filters: { filters: { ilvl: { min: 80 } } }, trade_filters: { filters: { indexed: { option: "1day" }, price: { option: "divine", max: 3 } } } } }, sort: { price: "desc" } };
    const out = watchQuery({ id: "s", kind: "search", name: "Ring", base: "", enabled: true, query }, { top: 100, shaky: false }) as any;
    expect(out.query.filters).toEqual({ type_filters: { filters: { ilvl: { min: 80 } } }, trade_filters: { filters: { indexed: { option: "1day" }, price: { max: 140 } } } });
    expect(out.query.status.option).toBe("securable");
    expect(query.query.filters.trade_filters.filters.price.max).toBe(3);
  });
});

describe("a listing just put on sale", () => {
  const limit = limitOf(headhunter, 50, snapshot)!;
  it("a Headhunter for 5 exalted is a deal", () => {
    const verdict = judge(listing(), headhunter, limit, value, "");
    expect(verdict).toMatchObject({ deal: { title: "Headhunter", exalted: 5, off: 99, token: "ticket", corrupted: false } });
  });
  it("compares in the same currency", () => {
    expect(judge(listing({ amount: 170, currency: "divine" }), headhunter, limit, value, "")).toMatchObject({ deal: { off: 51 } });
    expect(judge(listing({ amount: 340, currency: "divine" }), headhunter, limit, value, "")).toEqual({ skip: "tooDear" });
  });
  it("is left alone without a sure price, a ticket, or when it is the user's own", () => {
    expect(judge(listing({ currency: "strange-orb" }), headhunter, limit, value, "")).toEqual({ skip: "unknownCurrency" });
    expect(judge(listing({ amount: undefined, currency: "" }), headhunter, limit, value, "")).toEqual({ skip: "noPrice" });
    expect(judge(listing({ hideoutToken: undefined }), headhunter, limit, value, "")).toEqual({ skip: "notInstant" });
    expect(judge(listing(), headhunter, limit, value, "Tarn#1234")).toEqual({ skip: "own" });
  });
  it("is another offer once its price changes", () => {
    const id = (l: Listing) => (judge(l, headhunter, limit, value, "") as any).deal.id;
    expect(id(listing())).toBe(id(listing()));
    expect(id(listing())).not.toBe(id(listing({ amount: 6 })));
  });
});

it("values a trade site currency in Exalted Orbs, or says it doesn't know", () => {
  const prices = { values: { "Divine Orb": 1, "Orb of Annulment": 0.5, "Greater Chaos Orb": 0.1 }, units: { exalted: 0.01 } };
  const ids = { "Divine Orb": "divine", "Orb of Annulment": "annul", "Rune": "rune" };
  expect(["exalted", "divine", "annul", "greater-chaos", "rune", "?"].map((id) => currencyValue(id, prices, ids))).toEqual([1, 100, 50, 10, undefined, undefined]);
  expect([currencyValue("exalted", null, ids), currencyValue("divine", null, ids)]).toEqual([1, undefined]);
});

it("offers to hunt what is dear and often on sale, or what is typed", () => {
  const unique = (name: string, exalted: number, listings: number) => ({ name, base: "Belt", exalted, listings, change: 0, days: [], page: "" });
  const items = [unique("The Last Flame", 1_200_000, 2), unique("Temporalis", 750_000, 35), unique("Mageblood", 119_000, 2956), unique("Headhunter", 84_000, 310), unique("Waistgate", 1, 900)];
  const names = (typed: string, hunted: string[] = []) => toHunt(items, hunted.map((name) => ({ id: name, kind: "unique", name, base: "Belt", enabled: true })), typed).map(({ name }) => name);
  expect(names("")).toEqual(["Mageblood", "Temporalis", "Headhunter", "Waistgate", "The Last Flame"]);
  expect(names("", ["Mageblood"])[0]).toBe("Temporalis");
  expect(names("la belt")).toEqual(["The Last Flame"]);
});
