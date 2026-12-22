import { describe, expect, it, vi } from "vitest";
import { showGroundLabels, type GroundContext, type GroundLabel } from "./ground-labels";
import type { ScreenLine } from "./screen-read";

vi.mock("./listing", () => ({ currencyIcon: (id: string) => `https://web.poecdn.com/${id}.png` }));

const line = (text: string, x: number, y: number): ScreenLine => ({ text, x, y, width: text.length * 10, height: 20 });
const context = (more: Partial<GroundContext> = {}): GroundContext => ({
  values: { "Divine Orb": 300, "Orb of Annulment": 60 }, uniques: null, units: { exalted: 1, divine: 300 },
  bases: { "Adorned Coat": { itemClass: "Body Armour" }, "Slink Boots": { itemClass: "Boots" } },
  basePrice: async () => 450, best: true, ...more,
});
const run = async (lines: ScreenLine[], more: Partial<GroundContext> = {}) => {
  const shown: GroundLabel[][] = [];
  const done = await showGroundLabels(lines, context(more), async (labels) => void shown.push(labels));
  return { done, shown };
};

describe("showGroundLabels", () => {
  it("puts the currency's icon and the value beside the item", async () => {
    const { done, shown } = await run([line("Orb of Annulment", 100, 50)]);
    expect(done).toBe(true);
    expect(shown).toEqual([[{ x: 260, y: 50, height: 20, text: "60", unit: "ex", icon: "https://web.poecdn.com/exalted.png", muted: false, best: false }]]);
  });
  it("shows an exceptional base at once, then its price when the trade site answers", async () => {
    const { shown } = await run([line("EXCEPTIONAL ADORNED COAT", 0, 0), line("Orb of Annulment", 400, 90)]);
    expect(shown.map((labels) => labels.map((l) => l.text))).toEqual([["…", "60"], ["≥ 1.5", "60"]]);
    expect(shown[1][0]).toMatchObject({ unit: "div", best: true, muted: false });
  });
  it("asks once for two of the same base", async () => {
    const basePrice = vi.fn(async () => 450);
    await run([line("Exceptional Adorned Coat", 0, 0), line("Exceptional Adorned Coat", 300, 90)], { basePrice });
    expect(basePrice).toHaveBeenCalledTimes(1);
  });
  it("says when nobody sells one, or when the site makes it wait, and then asks no more", async () => {
    expect((await run([line("Exceptional Adorned Coat", 0, 0)], { basePrice: async () => undefined })).shown.slice(-1)[0]).toMatchObject([{ text: "no price", muted: true }]);
    const basePrice = vi.fn(async () => { throw "wait:7"; });
    const { shown } = await run([line("Exceptional Adorned Coat", 0, 0), line("Exceptional Slink Boots", 0, 90)], { basePrice });
    expect(shown.slice(-1)[0]).toMatchObject([{ text: "wait 7 s", muted: true }, { text: "wait 7 s", muted: true }]);
    expect(basePrice).toHaveBeenCalledTimes(1);
  });
  it("stops once the labels are gone from the screen", async () => {
    const basePrice = vi.fn(async () => 450);
    const show = vi.fn().mockRejectedValue("expired screen read");
    expect(await showGroundLabels([line("Exceptional Adorned Coat", 0, 0)], context({ basePrice }), show)).toBe(true);
    expect(show).toHaveBeenCalledTimes(1);
    expect(basePrice).not.toHaveBeenCalled();
  });
  it("leaves the screen to the other readings when no item is priced", async () => {
    expect(await run([line("Some text", 0, 0)])).toEqual({ done: false, shown: [] });
  });
});
