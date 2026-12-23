import { describe, expect, it, vi } from "vitest";
import type { ModData } from "../data/game-data";
import modData from "../data/mod-data.json";
import type { Label } from "./labels";
import type { ScreenLine } from "./lines";
import { findRewards, rewardLabels, tierLabels } from "./list-labels";
import { labelScreen } from "./label-screen";

vi.mock("../trade/listing", () => ({ currencyIcon: (id: string) => id }));

const data = modData as unknown as ModData;
const market = { values: { "Divine Orb": 300, "Orb of Annulment": 60, "Exalted Orb": 1 }, units: { exalted: 1, divine: 300, chaos: 10 } };
/** One above the other, ending at the same place. */
const list = (...texts: string[]): ScreenLine[] => texts.map((text, at) => ({ text, x: 500 - text.length * 10, y: 200 + at * 40, width: text.length * 10, height: 20 }));
const said = (labels: Label[]) => labels.map(({ name, text, prices, best }) => [name, [text, ...prices.map(({ amount, unit }) => `${amount} ${unit}`)].filter(Boolean).join(" "), best]);

const labelsOf = (lines: ScreenLine[], standOut = true) => rewardLabels(findRewards(lines, Object.keys(market.values)), market, standOut);

describe("the labels of a list of rewards", () => {
  const LIST = list("1x Orb of Annulment", "3x Divine Orb", "Skill: Rain of Blades", "5x Exalted Orb");
  const NOTE = ["", "Experimental OCR: a line may be missed or misread", false];

  it("have the values of the whole stacks, the dearest marked, and a note above", () => {
    const labels = labelsOf(LIST);
    expect(said(labels)).toEqual([
      ["Orb of Annulment", "60 ex 6 chaos", false], ["Divine Orb", "3 div", true], ["Exalted Orb", "5 ex 0.5 chaos", false],
      ["Skill: Rain of Blades", "no price", false], NOTE,
    ]);
    expect(labels[0]).toMatchObject({ x: 500, y: 200, height: 20, muted: false });
    expect(labels.slice(-2)).toMatchObject([{ muted: true }, { x: 500, y: 172, muted: true }]);
    expect(said(labelsOf(LIST, false)).some(([, , best]) => best)).toBe(false);
  });
  it("leave out what is elsewhere on the screen", () => {
    const labels = labelsOf([...LIST, { text: "Divine Orb", x: 1500, y: 20, width: 100, height: 20 }]);
    expect(labels.filter(({ name }) => name === "Divine Orb")).toHaveLength(1);
  });
});

describe("the labels of modifiers", () => {
  const CHOICES = ["1.2 LIFE REGENERATION PER SECOND", "10% INCREASED MANA COST EFFICIENCY", "+5 TO INTELLIGENCE"];
  it("have the tiers, the best marked", () => {
    const labels = tierLabels(list("FARIDUN MASK", ...CHOICES), null, data);
    expect(labels.map(({ text }) => text.replace(/ · .*/, "").replace(/\/\d+/, "/n"))).toEqual(["T8/n", "T1/n", "T9/n", "Experimental OCR: a line may be missed or misread"]);
    expect(labels.map(({ best }) => best)).toEqual([false, true, false, false]);
  });
  it("leave out those of the item itself, above the Well of Souls' line", () => {
    const lines = list("FARIDUN MASK", CHOICES[0], "Take this item to the Well of Souls to reveal", CHOICES[2]);
    expect(tierLabels(lines, null, data)).toHaveLength(2);
    expect(tierLabels(list("Inventory"), null, data)).toEqual([]);
  });
});

describe("what is labelled", () => {
  const CHOICES = list("FARIDUN MASK", "1.2 LIFE REGENERATION PER SECOND");
  const GROUND = [{ text: "Divine Orb", x: 100, y: 20, width: 100, height: 20 }, { text: "Orb of Annulment", x: 900, y: 500, width: 160, height: 20 }];
  const REWARDS = list("1x Orb of Annulment", "3x Divine Orb", "5x Exalted Orb");
  const run = async (lines: ScreenLine[], auto = false, prices = true, fails = false) => {
    const show = vi.fn(async (_labels: Label[], _keep: boolean) => { if (fails) throw "expired screen read"; });
    const done = await labelScreen(lines, { auto, market: prices ? { ...market, uniques: null, lowest: async () => undefined } : null, item: null, data, standOut: true }, show);
    return [done, ...show.mock.calls.map(([labels, keep]) => `${labels[0].name}${keep ? ", kept" : ""}`)];
  };
  it("is a list, or what lies on the ground, or modifiers", async () => {
    expect(await run(REWARDS)).toEqual([true, "Orb of Annulment"]);
    expect(await run(GROUND)).toEqual([true, "Divine Orb, kept"]);
    expect(await run(CHOICES)).toEqual([true, "1.2 LIFE REGENERATION PER SECOND"]);
    expect(await run(list("Inventory"))).toEqual([false]);
  });
  it("is only what lies on the ground, with the game's own key", async () => {
    expect(await run(GROUND, true)).toEqual([true, "Divine Orb, kept"]);
    expect(await run(CHOICES, true)).toEqual([false]);
  });
  it("has no value when prices aren't wanted", async () => {
    expect(await run(GROUND, false, false)).toEqual([false]);
    expect(await run(CHOICES, false, false)).toEqual([true, "1.2 LIFE REGENERATION PER SECOND"]);
  });
  it("isn't said in the overlay instead, when it came too late", async () => {
    for (const lines of [REWARDS, GROUND, CHOICES]) expect((await run(lines, false, true, true))[0]).toBe(true);
  });
});
