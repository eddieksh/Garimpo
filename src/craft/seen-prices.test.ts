import { beforeEach, expect, it, vi } from "vitest";
import type { Idea } from "./ideas";
import { atGamePrices, check, readPairs } from "./pairs";

const { stored } = vi.hoisted(() => {
  const stored = new Map<string, string>();
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value) });
  return { stored };
});
vi.mock("@tauri-apps/api/core", () => ({ invoke: async () => null }));
import { exchangeLabels } from "./exchange-labels";
import { keepSeen, lastSeen, LASTS, priceSeen, readSeen, seen } from "./seen-prices";

const title = { x: 400, y: 100, width: 300, height: 24 };
const NOW = 1_800_000_000_000;
const buying = priceSeen({ want: "Liquid Envy", have: "Chaos Orb", ratio: [1.73, 1], title }, NOW)!;
const selling = priceSeen({ want: "Chaos Orb", have: "Liquid Disgust", ratio: [1.6, 1], title }, NOW)!;
beforeEach(() => { stored.clear(); readSeen(null); });

it("tells what one costs, and what one gives", () => {
  expect(buying).toMatchObject({ name: "Liquid Envy", side: "buy", price: { unit: "chaos" } });
  expect(buying.price.price).toBeCloseTo(0.578, 3);
  expect(selling).toEqual({ name: "Liquid Disgust", side: "sell", price: { unit: "chaos", price: 1.6, at: NOW } });
  expect(priceSeen({ want: "Chaos Orb", have: "Divine Orb", ratio: [12, 1], title }, NOW)).toBeUndefined();
  expect(priceSeen({ want: "Liquid Envy", have: "Liquid Disgust", ratio: [3, 1], title }, NOW)).toBeUndefined();
});
it("keeps both sides for half an hour, for one league", () => {
  keepSeen("League", buying);
  keepSeen("League", { ...selling, name: "Liquid Envy" });
  expect(lastSeen("League", "Liquid Envy", "buy", NOW + 1)).toEqual(buying.price);
  expect(lastSeen("League", "Liquid Envy", "sell", NOW + 1)?.price).toBe(1.6);
  expect(lastSeen("League", "Liquid Envy", "buy", NOW + LASTS)).toBeUndefined();
  expect(lastSeen("Another", "Liquid Envy", "buy", NOW)).toBeUndefined();
  keepSeen("Another", selling);
  expect(Object.keys(seen.items)).toEqual(["Liquid Disgust"]);
});
it("reads nothing from what is damaged", () => {
  for (const kept of ["{", "null", '{"league":"a","items":{"b":{"buy":{"unit":"gold","price":1,"at":1},"sell":{"unit":"chaos","price":-1,"at":1}},"c":null}}']) {
    readSeen(kept);
    expect(Object.values(seen.items).every((one) => !one.buy && !one.sell)).toBe(true);
  }
});

it("calls a loss what the averages called a profit", () => {
  // On 2026-12-24 by poe.ninja: +14 %. In the game: bought at 1.73 for a chaos, and sold at 1.60 chaos.
  const pairs = (rate: number) => readPairs({ core: { primary: "divine", rates: { exalted: 292, chaos: 23.4 } }, pairs: [{ id: "chaos", rate, volumePrimaryValue: 60 }] });
  const idea = { parts: [{ name: "Liquid Envy", count: 3 }], to: "Liquid Disgust" } as Idea;
  const averages = check(idea, (name) => pairs(name === "Liquid Envy" ? 0.59 : 2.03))!;
  // Little traded: 14 % isn't enough to send anybody to buy.
  expect(averages.verdict).toBe("thin");
  const chaos = 292 / 23.4;
  const known: Record<string, number> = { "Liquid Disgust": 1.6 * chaos };
  const seenOf = (name: string) => (known[name] ? { price: known[name]!, at: NOW } : undefined);
  expect(atGamePrices(averages, () => undefined)).toBe(averages);
  // The sale alone tells already.
  expect(atGamePrices(averages, seenOf)).toMatchObject({ verdict: "loses", real: { isWhole: false } });
  known["Liquid Envy"] = chaos / 1.73;
  const whole = atGamePrices(averages, seenOf);
  expect(whole).toMatchObject({ verdict: "loses", real: { isWhole: true } });
  expect(whole.margin).toBeCloseTo((1.6 / (3 / 1.73) - 1) * 100);
  known["Liquid Disgust"] = 2 * chaos;
  expect(atGamePrices(averages, seenOf).verdict).toBe("pays");
});

it("says over the game what was read, and what is missing", () => {
  const market = { league: "League", fetchedAt: 1, values: { "Liquid Envy": 7, "Liquid Disgust": 25, "Chaos Orb": 12.5, "Exalted Orb": 1 }, units: { exalted: 1, chaos: 12.5, divine: 292 } };
  const line = (text: string, x: number, y: number, height = 20) => ({ text, x, y, width: text.length * 10, height });
  const screen = (want: string, have: string, ratio: string) => [line("I WANT", 143, 103), line("MARKET RATIO", 443, 73), line(ratio, 463, 103), line(want, 97, 156), line(have, 733, 156)];
  const said = (...about: Parameters<typeof screen>) => exchangeLabels(screen(...about), market, NOW)?.map(({ text }) => text);
  expect(said("Liquid Envy", "Chaos Orb", "1.73 : 1")).toEqual(["Read: Liquid Envy costs 0.58 chaos", "Now read the sale of Liquid Disgust"]);
  expect(said("Chaos Orb", "Liquid Disgust", "1.60 : 1")).toEqual(["Read: Liquid Disgust sells for 1.6 chaos", "Liquid Disgust: loss of 7.7%"]);
  expect(said("Chaos Orb", "Exalted Orb", "1 : 12.5")).toEqual([expect.stringContaining("Only a trade of an item")]);
  expect(said("Chaos Orb", "Liquid Disgust", "???")).toEqual([expect.stringContaining("couldn't be read")]);
  expect(exchangeLabels([line("Divine Orb", 10, 10)], market, NOW)).toBeUndefined();
});
