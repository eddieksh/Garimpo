import { expect, it } from "vitest";
import { filterRows, followedRows, marketRows, movers, toggleFollowed, shortPrice, sparkline, type MarketFilter } from "./rows";
import { readUniques, exaltedPerPrimary } from "./unique-prices";

const uniques = { league: "L", fetchedAt: 0, items: readUniques({ core: { primary: "divine", rates: { exalted: 300 } }, lines: [
  { name: "Headhunter", baseType: "Heavy Belt", detailsId: "hh", primaryValue: 348, listingCount: 238, sparkLine: { totalChange: 9.85, data: [0, 9.85] } },
  { name: "Rare One", baseType: "Wide Belt", primaryValue: 1000, listingCount: 2, sparkLine: { totalChange: 149, data: [] } },
  { name: "Broken", baseType: "Wide Belt", primaryValue: 0, listingCount: 2 },
] }, "unique-accessories") };
const currency = {
  values: { "Divine Orb": 1, "Exalted Orb": 1 / 300, "Chaos Orb": 0.04 }, units: { exalted: 1 / 300 },
  trends: { "Divine Orb": { change: 6.84, days: [1, 2], volume: 10 }, "Chaos Orb": { change: -20, days: [], volume: 20 } }, pages: { "Divine Orb": "currency/divine-orb" },
};
const rows = marketRows(currency, uniques);
const filter = (f: Partial<MarketFilter> = {}) => filterRows(rows, { text: "", kind: "all", trend: "all", min: 0, solid: false, sort: "price", ...f }).map((r) => r.name);

it("puts every price in Exalted Orbs", () => {
  expect(rows.find((r) => r.name === "Headhunter")!.exalted).toBeCloseTo(104400);
  expect(rows.find((r) => r.name === "Divine Orb")).toMatchObject({ exalted: 300, volume: 3000, base: "" });
  expect(rows.some((r) => r.name === "Broken")).toBe(false);
  expect(exaltedPerPrimary({ primary: "divine" })).toBeUndefined();
});
it("filters and sorts", () => {
  expect(filter()).toEqual(["Rare One", "Headhunter", "Divine Orb", "Chaos Orb", "Exalted Orb"]);
  expect(filter({ solid: true, kind: "unique" })).toEqual(["Headhunter"]);
  expect(filter({ trend: "up", sort: "change" })).toEqual(["Rare One", "Headhunter", "Divine Orb"]);
  expect(filter({ trend: "down" })).toEqual(["Chaos Orb"]);
  expect(filter({ text: "belt head" })).toEqual(["Headhunter"]);
  expect(filter({ kind: "currency", sort: "activity" })).toEqual(["Chaos Orb", "Divine Orb", "Exalted Orb"]);
});
it("draws a line only with two days known", () => {
  expect(sparkline([null, 1])).toBe("");
  expect(sparkline([0, null, 10])).toBe("M0.0 18.0 L60.0 2.0");
});
it("writes a price in divines from one divine", () => {
  const f = (v: number) => v.toFixed(1);
  expect([shortPrice(600, 300, f), shortPrice(299, 300, f), shortPrice(600, undefined, f), shortPrice(0, 300, f)]).toEqual(["2.0 div", "299.0 ex", "600.0 ex", ""]);
});
it("follows an item with its price of that day, and stops", () => {
  const hh = rows.find((r) => r.name === "Headhunter")!;
  const list = toggleFollowed([], { ...hh, exalted: 52200 }, 5);
  expect(list).toEqual([{ name: "Headhunter", base: "Heavy Belt", exalted: 52200, since: 5 }]);
  expect(followedRows(rows, list)[0]!.since).toBeCloseTo(100);
  expect(followedRows([], list)[0]).toMatchObject({ row: undefined, since: undefined });
  expect(filterRows(rows, { text: "", kind: "followed", trend: "all", min: 0, solid: false, sort: "price" }, list).map((r) => r.name)).toEqual(["Headhunter"]);
  expect(toggleFollowed(list, hh, 9)).toEqual([]);
});
it("shows the biggest moves, without uncertain or tiny prices", () => {
  const week = [0, 1, 2, 3, 4, 5, 6];
  const steady = rows.map((r) => ({ ...r, days: week, volume: r.base ? undefined : 6000 }));
  expect(movers(steady, "up", 20, 5).map((r) => r.name)).toEqual(["Headhunter", "Divine Orb"]);
  expect(movers(steady, "down", 20, 5)).toEqual([]);
  expect(movers(steady, "down", 1, 5).map((r) => r.name)).toEqual(["Chaos Orb"]);
  // Two days known, or a handful on sale: left out.
  expect(movers(steady.map((r) => ({ ...r, days: [null, 1, 2] })), "up", 20, 5)).toEqual([]);
  expect(movers(steady.map((r) => ({ ...r, listings: 19 })), "up", 20, 5).map((r) => r.name)).toEqual(["Divine Orb"]);
  expect(movers(steady.map((r) => ({ ...r, volume: 4000 })), "up", 20, 5).map((r) => r.name)).toEqual(["Headhunter"]);
});
