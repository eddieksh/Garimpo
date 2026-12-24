import { describe, expect, it } from "vitest";
import { HISTORY_MAX, profitOf, readingOf, readProjects, withReading, type CraftProject, type Market } from "./profit";

const VALUES: Record<string, number> = { "Chaos Orb": 10, "Perfect Essence": 150 };
const TRENDS: Record<string, number> = { "Chaos Orb": 100, "Perfect Essence": 0 };
const market: Market = { value: (n) => VALUES[n], trend: (n) => (n in TRENDS ? { change: TRENDS[n]!, days: [] } : undefined), divine: 300 };
const project = (p: Partial<CraftProject> = {}): CraftProject => ({
  id: "1", name: "Ring", base: { amount: 1, unit: "divine" }, materials: [{ name: "Chaos Orb", count: 5 }, { name: "Perfect Essence", count: 1 }], attempts: 2, sale: { amount: 5, unit: "divine" }, history: [], ...p,
});
const day = 86_400_000;

describe("the profit of a craft", () => {
  it("is the sale less the base and every try's materials", () => {
    expect(profitOf(project(), market)).toMatchObject({ cost: 700, sale: 1500, profit: 800, missing: [] });
    expect(profitOf(project(), market).margin).toBeCloseTo(114.29, 1);
  });
  it("is unknown rather than wrong when a price is missing", () => {
    const p = profitOf(project({ materials: [{ name: "Chaos Orb", count: 1 }, { name: "Unknown", count: 1 }] }), market);
    expect(p).toEqual({ cost: undefined, sale: 1500, missing: ["Unknown"] });
    expect(profitOf(project(), { ...market, divine: undefined }).profit).toBeUndefined();
    expect(profitOf(project({ sale: undefined }), market).profit).toBeUndefined();
  });
  it("can be a loss", () => {
    expect(profitOf(project({ sale: { amount: 1, unit: "divine" } }), market).profit).toBe(-400);
  });
  it("follows the materials' cost over 7 days, by their weight", () => {
    // 50 ex of chaos were 25; the essence stayed at 150.
    expect(profitOf(project(), market).costChange).toBeCloseTo((200 / 175 - 1) * 100);
    expect(profitOf(project({ materials: [] }), market).costChange).toBeUndefined();
  });
  it("takes the price the user saw in the game over the market's, in any of the currencies", () => {
    const materials = [{ name: "Chaos Orb", count: 5, price: { amount: 2, unit: "exalted" as const } }, { name: "Unknown", count: 1, price: { amount: 3, unit: "chaos" as const } }];
    const p = project({ base: { amount: 0, unit: "exalted" }, materials, attempts: 1 });
    expect(profitOf(p, { ...market, chaos: 10 })).toMatchObject({ cost: 40, missing: [] });
    expect(profitOf(p, market).missing).toEqual(["Unknown"]);
    expect(readProjects(JSON.stringify([p]))).toEqual([p]);
  });
  it("sells at the market's price when the result is on it, unless one is typed", () => {
    const history = [{ at: 0, low: 1, typical: 1, found: 1 }, { at: 1, low: 1, typical: 2, found: 1 }];
    expect(profitOf(project({ sale: undefined, result: "Perfect Essence", history }), market, 2)).toMatchObject({ sale: 150, saleChange: 0 });
    expect(profitOf(project({ result: "Perfect Essence" }), market)).toMatchObject({ sale: 1500 });
    expect(profitOf(project({ result: "Perfect Essence" }), market).saleChange).toBeUndefined();
    expect(profitOf(project({ sale: undefined, result: "Unknown" }), market).profit).toBeUndefined();
    expect(readProjects(JSON.stringify([project({ result: "Chaos Orb" })]))).toEqual([project({ result: "Chaos Orb" })]);
  });
  it("uses the last reading, and compares it with the week's first", () => {
    const history = [{ at: 0, low: 1, typical: 1, found: 1 }, { at: 10 * day, low: 800, typical: 1000, found: 9 }, { at: 12 * day, low: 1000, typical: 1200, found: 9 }];
    const p = profitOf(project({ sale: undefined, history }), market, 13 * day);
    expect(p).toMatchObject({ sale: 1200, profit: 500 });
    expect(p.saleChange).toBeCloseTo(20);
  });
});

describe("a reading of the trade site", () => {
  it("takes the middle of the five cheapest: one trap price doesn't make the market", () => {
    expect(readingOf([1, 900, undefined, 1000, 950, 1100, 9000], 40, 7)).toEqual({ at: 7, low: 1, typical: 950, found: 40 });
    expect(readingOf([100, 200], 2, 7)!.typical).toBe(150);
    expect(readingOf([undefined], 3, 7)).toBeUndefined();
  });
  it("keeps the last ones only", () => {
    let p = project();
    for (let i = 0; i < HISTORY_MAX + 5; i++) p = withReading(p, { at: i, low: 1, typical: 1, found: 1 });
    expect([p.history.length, p.history[0]!.at]).toEqual([HISTORY_MAX, 5]);
  });
});

it("reads back what it stored, and survives damage", () => {
  const p = project({ search: { label: "Ring", query: { query: {} } }, history: [{ at: 1, low: 2, typical: 3, found: 4 }] });
  expect(readProjects(JSON.stringify([p]))).toEqual([p]);
  expect(readProjects("not json")).toEqual([]);
  expect(readProjects(null)).toEqual([]);
  expect(readProjects(JSON.stringify([5, { id: "2", name: "Bare", materials: [{ name: "x", count: -1 }, null], attempts: 0 }]))).toEqual([{ id: "2", name: "Bare", base: { amount: 0, unit: "exalted" }, materials: [], attempts: 1, history: [] }]);
});
