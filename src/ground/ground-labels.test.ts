import { describe, expect, it, vi } from "vitest";
import { showGroundLabels, type GroundContext } from "./ground-labels";
import type { Label } from "./labels";
import type { ScreenLine } from "./lines";

vi.mock("../trade/listing", () => ({ currencyIcon: (id: string) => `https://web.poecdn.com/${id}.png` }));

const line = (text: string, x: number, y: number): ScreenLine => ({ text, x, y, width: text.length * 10, height: 20 });
const context = (more: Partial<GroundContext> = {}): GroundContext => ({
  values: { "Divine Orb": 300, "Orb of Annulment": 60 }, uniques: null, units: { exalted: 1, divine: 300, chaos: 10 },
  bases: { "Adorned Coat": { itemClass: "Body Armour" }, "Slink Boots": { itemClass: "Boots" } },
  lowest: async () => 450, best: true, ...more,
});
/** As read on screen. */
const say = (l: Label) => [l.text, ...l.prices.map((p) => `${p.amount} ${p.unit}`)].filter(Boolean).join(" ");
const run = async (lines: ScreenLine[], more: Partial<GroundContext> = {}) => {
  const shown: Label[][] = [];
  const done = await showGroundLabels(lines, context(more), async (labels) => void shown.push(labels));
  return { done, shown };
};

describe("showGroundLabels", () => {
  it("puts the currencies' icons and the value beside the item", async () => {
    const { done, shown } = await run([line("Orb of Annulment", 100, 50)]);
    expect(done).toBe(true);
    expect(shown).toEqual([[{ x: 260, y: 50, height: 20, name: "Orb of Annulment", text: "", prices: [{ amount: "60", unit: "ex", icon: "https://web.poecdn.com/exalted.png" }, { amount: "6", unit: "chaos", icon: "https://web.poecdn.com/chaos.png" }], muted: false, best: false }]]);
  });
  it("shows an exceptional base at once, then its price when the trade site answers", async () => {
    const { shown } = await run([line("EXCEPTIONAL ADORNED COAT", 0, 0), line("Orb of Annulment", 400, 90)]);
    expect(shown.map((labels) => labels.map(say))).toEqual([["…", "60 ex 6 chaos"], ["min. 450 ex 45 chaos", "60 ex 6 chaos"]]);
    expect(shown[1][0]).toMatchObject({ best: true, muted: false });
  });
  it("shows a unique's estimate, then the lowest price on the trade site", async () => {
    const uniques = { league: "L", fetchedAt: 0, items: [{ key: "h", name: "Headhunter", base: "Heavy Belt", exalted: 900, listings: 50 }] } as never;
    const lowest = vi.fn(async (_queries: object[]): Promise<number | undefined> => 600);
    const { shown } = await run([line("Headhunter", 0, 0)], { uniques, lowest });
    expect(shown.map((l) => say(l[0]))).toEqual(["≈ 3 div", "min. 2 div"]);
    expect(lowest.mock.calls[0][0]).toMatchObject([{ query: { name: "Headhunter", type: "Heavy Belt" } }]);
    // Nobody sells one, or the site makes it wait: the estimate stays.
    for (const answer of [async () => undefined, async () => { throw "wait:7"; }])
      expect((await run([line("Headhunter", 0, 0)], { uniques, lowest: answer })).shown.map((l) => say(l[0])).slice(-1)).toEqual(["≈ 3 div"]);
  });
  it("never gives an unidentified unique the price of what it may be", async () => {
    const of = (name: string, exalted: number) => ({ key: name, name, base: "Heavy Belt", exalted, listings: 50 });
    const label = { ...line("Heavy Belt", 0, 0), unique: true };
    // Whether several are known of its base, or one alone.
    for (const items of [[of("Headhunter", 90_000), of("Ryslatha's Coil", 5)], [of("Headhunter", 90_000)]]) {
      const lowest = vi.fn(async (_queries: object[]): Promise<number | undefined> => 7);
      const { shown } = await run([label], { uniques: { league: "L", fetchedAt: 0, items } as never, lowest });
      expect(shown.map((l) => say(l[0]))).toEqual(["unidentified …", "unidentified min. 7 ex 0.7 chaos"]);
      expect(shown.flat().map(({ name }) => name)).toEqual(["Heavy Belt", "Heavy Belt"]);
      expect(lowest.mock.calls[0][0]).toMatchObject([{ query: { type: "Heavy Belt", filters: { misc_filters: { filters: { identified: { option: "false" } } } } } }]);
      const none = await run([label], { uniques: { league: "L", fetchedAt: 0, items } as never, lowest: async () => undefined });
      expect(none.shown.slice(-1)[0]).toMatchObject([{ text: "unidentified no price", prices: [], muted: true, best: false }]);
    }
  });
  it("asks once for two of the same base", async () => {
    const lowest = vi.fn(async () => 450);
    await run([line("Exceptional Adorned Coat", 0, 0), line("Exceptional Adorned Coat", 300, 90)], { lowest });
    expect(lowest).toHaveBeenCalledTimes(1);
  });
  it("says when nobody sells one, or when the site makes it wait, and then asks no more", async () => {
    expect((await run([line("Exceptional Adorned Coat", 0, 0)], { lowest: async () => undefined })).shown.slice(-1)[0]).toMatchObject([{ text: "no price", muted: true }]);
    const lowest = vi.fn(async () => { throw "wait:7"; });
    const { shown } = await run([line("Exceptional Adorned Coat", 0, 0), line("Exceptional Slink Boots", 0, 90)], { lowest });
    expect(shown.slice(-1)[0]).toMatchObject([{ text: "wait 7 s", muted: true }, { text: "wait 7 s", muted: true }]);
    expect(lowest).toHaveBeenCalledTimes(1);
  });
  it("says so when a search fails, and goes on with the next item", async () => {
    const lowest = vi.fn().mockRejectedValueOnce("the trade site answered 503").mockResolvedValue(20);
    const { shown } = await run([line("Exceptional Adorned Coat", 0, 0), line("Exceptional Slink Boots", 0, 90)], { lowest });
    expect(shown.slice(-1)[0].map(say)).toEqual(["search failed", "min. 20 ex 2 chaos"]);
  });
  it("stops once the labels are gone from the screen", async () => {
    const lowest = vi.fn(async () => 450);
    const show = vi.fn().mockRejectedValue("expired screen read");
    expect(await showGroundLabels([line("Exceptional Adorned Coat", 0, 0)], context({ lowest }), show)).toBe(true);
    expect(show).toHaveBeenCalledTimes(1);
    expect(lowest).not.toHaveBeenCalled();
  });
  it("leaves the screen to the other readings when no item is priced", async () => {
    expect(await run([line("Some text", 0, 0)])).toEqual({ done: false, shown: [] });
  });
});
