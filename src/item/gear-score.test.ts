import { describe, expect, it } from "vitest";
import { modData } from "../data/mod-data";
import { autoScore, DEFAULT_SKIP, listingLinePoints, listingScore, scoreSkipped, scoreTypes, tierScore, verdict } from "./gear-score";
import { ruleKey, withRule, NO_RULES } from "./tier-rules";

it("a listing's modifier of two lines has the points of its own rule", () => {
  const lines = [{ text: "50% increased Physical Damage", tier: "P3" }, { text: "+100 to Accuracy Rating" }];
  const rules = withRule(NO_RULES, ruleKey(lines.map(({ text }) => text).join("\n")), "", { score: 10 });
  expect(listingLinePoints([{ kind: "explicit", lines }], "Daggers", rules)).toEqual([[8, undefined]]);
  // Without one, as any other.
  expect(listingLinePoints([{ kind: "explicit", lines }], "Daggers", NO_RULES)).toEqual([[80, undefined]]);
});

describe("the points of a tier", () => {
  it("go down by a tenth of the best one's, unless the user wrote others", () => {
    expect([1, 2, 12].map((tier) => autoScore(10, tier))).toEqual([10, 9, 0]);
    const rule = { type: "x", itemClass: "", score: 10, scores: [null, 5] };
    expect([1, 2, 3, undefined].map((tier) => tierScore(rule, tier))).toEqual([10, 5, 8, undefined]);
    expect([tierScore({ type: "x", itemClass: "" }, 1), tierScore(undefined, 3)]).toEqual([100, 80]);
  });
  it("add up for a listing, by its explicit modifiers", () => {
    const rules = withRule(NO_RULES, ruleKey("+(80-89) to maximum Life"), "", { score: 10 });
    const lines = [{ text: "+80 to maximum Life", tier: "P3" }, { text: "+20% to Fire Resistance", tier: "S2" }];
    expect(["explicit", "implicit"].map((kind) => listingScore([{ kind, lines }], "Gloves", rules))).toEqual([98, 0]);
  });
});

describe("the verdict", () => {
  const said = (score: number, ...levels: [number | null, number | null | undefined, string][]) => verdict(score, levels.map(([min, max, label]) => ({ min, max, label })))?.label;
  it("is the highest level reached", () => {
    const levels: Parameters<typeof said>[1][] = [[0, undefined, "Bad"], [20, undefined, "Good"], [40, undefined, "Awesome"]];
    expect([-5, 0, 25, 40].map((score) => said(score, ...levels))).toEqual([undefined, "Bad", "Good", "Awesome"]);
    expect(verdict(25, levels.map(([min, max, label]) => ({ min, max, label })))).toEqual({ label: "Good", rank: 1, of: 3, color: "#f0a65a", listing: "normal" });
  });
  it("may have limits, or none on a side", () => {
    const levels: Parameters<typeof said>[1][] = [[null, 50, "Bad"], [50, 100, "Good"], [100, null, "Awesome"]];
    expect([-10, 50, 100, 500].map((score) => said(score, ...levels))).toEqual(["Bad", "Good", "Awesome", "Awesome"]);
    expect(said(70, [0, 10, "Bad"])).toBeUndefined();
  });
});

it("some items have no score: those the user chose, or uniques, flasks, charms, coins and relics", () => {
  const skipped = (itemClass: string, rarity = "Magic", chosen?: string[]) => scoreSkipped({ itemClass, rarity }, chosen);
  expect(["Life Flasks", "Charms", "Coins", "Relics"].map((itemClass) => skipped(itemClass))).toEqual([true, true, true, true]);
  expect([skipped("Gloves", "Unique"), skipped("Gloves", "Rare")]).toEqual([true, false]);
  expect([skipped("Coin", "Magic", ["Coins"]), skipped("Gloves", "Unique", ["Charms"])]).toEqual([true, false]);
  expect([scoreTypes(modData).includes("Relics"), DEFAULT_SKIP.includes("Relics")]).toEqual([true, true]);
});
