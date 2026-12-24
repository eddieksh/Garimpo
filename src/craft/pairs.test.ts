import { describe, expect, it, vi } from "vitest";
import { placeOf } from "../market/poe-ninja";
import type { Idea } from "./ideas";
import { check, goldFor, inOrderOfWorth, readPairs, type Pair, type PairsAnswer } from "./pairs";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
import { askLive } from "./live";

const core = { primary: "divine", rates: { exalted: 292.3, chaos: 23.47 } };
const answer = (chaos: [number, number], divine: [number, number], exalted: [number, number], days = [1]): PairsAnswer => ({
  core,
  pairs: Object.entries({ chaos, divine, exalted }).map(([id, [rate, volumePrimaryValue]]) => ({ id, rate, volumePrimaryValue, history: days.map((of, day) => ({ timestamp: `day ${day}`, rate: rate * of })) })),
});
/** As poe.ninja had them on 2026-12-24. */
const SUFFERING = answer([59.38, 2254], [2.7, 698], [677.8, 82]), ISOLATION = answer([188.4, 4223], [8.42, 5103], [1870, 26]);
const idea = (parts = [{ name: "Suffering", count: 3 }], to = "Isolation"): Idea => ({ parts, to, cost: 0, sale: 0, profit: 0, margin: 0, volume: 0 });
const from = (all: Record<string, PairsAnswer>) => (name: string): Pair[] => readPairs(all[name] ?? {});

describe("a recipe in each currency", () => {
  it("is judged by what is bought and sold for the same one", () => {
    // By poe.ninja's one price for each this was +11%, and nobody in the game could have it.
    const checked = check(idea(), from({ Suffering: SUFFERING, Isolation: ISOLATION }))!;
    expect(checked.ways.map(({ unit, margin }) => [unit, Math.round(margin)])).toEqual([["chaos", 6], ["divine", 4]]);
    expect(checked.verdict).toBe("thin");
    expect(checked.profit).toBeCloseTo((188.4 - 3 * 59.38) * (292.3 / 23.47));
  });
  it("is worth a look only when it pays in all of them", () => {
    const well = answer([200, 4000], [8.9, 4000], [1, 0]);
    expect(check(idea(), from({ Suffering: SUFFERING, Isolation: well }))!.verdict).toBe("check");
    expect(check(idea(), from({ Suffering: SUFFERING, Isolation: answer([100, 4000], [9, 400], [1, 0]) }))!.verdict).toBe("loses");
  });
  it("isn't known without a currency on both sides", () => {
    expect(check(idea(), from({ Suffering: answer([59, 2000], [1, 0], [1, 0]), Isolation: answer([1, 0], [8, 2000], [1, 0]) }))).toBeUndefined();
    expect(check(idea(), () => [])).toBeUndefined();
  });
  it("adds up several things, and counts the days it paid", () => {
    const parts = [{ name: "Spark", count: 1 }, { name: "Cradle", count: 1 }];
    const only = (rate: number, days?: number[]) => answer([rate, 500], [1, 0], [1, 0], days);
    const [way] = check(idea(parts, "Core"), from({ Spark: only(18, [1, 1, 2]), Cradle: only(8, [1, 1, 1]), Core: only(33, [1, 0.8, 1]) }))!.ways;
    expect(way).toMatchObject({ buy: [18, 8], sell: 33, paid: 1, days: 3 });
    expect(way!.margin).toBeCloseTo((33 / 26 - 1) * 100);
  });
  it("puts what pays before what may not, whatever its margin", () => {
    const well = check(idea(), from({ Suffering: SUFFERING, Isolation: answer([230, 40], [10.5, 40], [1, 0]) }))!;
    const thin = check(idea(), from({ Suffering: SUFFERING, Isolation: ISOLATION }))!;
    expect(inOrderOfWorth([thin, well]).map(({ verdict }) => verdict)).toEqual(["check", "thin"]);
  });
  it("reads nothing from an answer that isn't one", () => {
    expect(readPairs({})).toEqual([]);
    expect(readPairs({ core, pairs: [{ id: "mirror", rate: 1 }, { id: "chaos", rate: 0 }] })).toEqual([]);
  });
});

it("counts the gold of what is received: the things, then the currency", () => {
  const parts = [{ name: "Concentrated Liquid Suffering", count: 3 }];
  expect(goldFor(parts, 188, "chaos")).toBe(3 * 920 + 188 * 160);
  expect(goldFor(parts, 8, "divine")).toBe(3 * 920 + 8 * 800);
  expect(goldFor([{ name: "Unknown", count: 1 }], 1, "chaos")).toBeUndefined();
});

it("knows where poe.ninja has a thing", () => {
  expect(placeOf("liquid-emotions/liquid-despair")).toEqual({ category: "Delirium", id: "liquid-despair" });
  for (const page of [undefined, "", "nowhere/x", "currency"]) expect(placeOf(page)).toBeUndefined();
});

describe("the prices of this minute", () => {
  const offers = (item: string, ...asked: [number, string, number][]) => ({ result: Object.fromEntries(asked.map(([price, currency, stock], place) => [place, { id: `${place}`, listing: { account: { name: "a" }, offers: [{ exchange: { currency, amount: price }, item: { currency: item, amount: 1, stock } }] } }])) });
  const recipe = { parts: [{ name: "Suffering", count: 3 }], to: "Isolation" };
  const rates = { exalted: 1, chaos: 10, divine: 300 };
  const ask = (game = [610, 1950]) => askLive(recipe, game, "League", rates, (name) => name.toLowerCase());

  it("are the typical ones of the cheapest sellers, whatever they are paid with", async () => {
    // One asks a tenth, one has too few, one an unknown currency.
    invoke.mockResolvedValueOnce(offers("suffering", [6, "chaos", 9], [60, "chaos", 9], [2, "divine", 5], [610, "exalted", 4], [1, "chaos", 1], [1, "mirror", 9]));
    invoke.mockResolvedValueOnce(offers("isolation", [7, "divine", 1], [200, "chaos", 1], [6.5, "divine", 1]));
    const live = await ask();
    expect(live.seen.map(({ site, price }) => [site, price])).toEqual([[600, 600], [2000, 1950]]);
    expect(live).toMatchObject({ cost: 1800, sale: 1950 });
    expect(live.margin).toBeCloseTo((1950 / 1800 - 1) * 100);
    expect(invoke.mock.calls.map(([command, { query }]) => [command, query.query.want])).toEqual([["trade_exchange", ["suffering"]], ["trade_exchange", ["isolation"]]]);
  });
  it("never call a profit what sellers only ask for", async () => {
    // Origin Core on 2026-12-24: asked at 5 divines, traded at 1.37. It was shown as +251 %.
    invoke.mockResolvedValueOnce(offers("suffering", [62, "chaos", 9]));
    invoke.mockResolvedValueOnce(offers("isolation", [22, "divine", 1], [23, "divine", 1]));
    const live = await ask();
    expect(live.seen[1]).toMatchObject({ isFar: true, price: 1950 });
    expect(live).toMatchObject({ cost: 1830, sale: 1950 });
  });
  it("are the game's when nobody sells, and none when the site refuses", async () => {
    invoke.mockResolvedValue({ result: {} });
    expect(await ask()).toMatchObject({ cost: 1830, sale: 1950, seen: [{ site: undefined }, { site: undefined }] });
    invoke.mockReset();
    invoke.mockRejectedValueOnce("wait:30");
    await expect(ask()).rejects.toBe("wait:30");
  });
});
