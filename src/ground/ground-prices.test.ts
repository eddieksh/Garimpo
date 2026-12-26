import { describe, expect, it } from "vitest";
import { exactPrices, groundPrices, isRewardList, splitLabels } from "./ground-prices";
import type { ScreenLine } from "./lines";
import type { UniqueSnapshot } from "../market/unique-prices";

const H = 20;
/** A line as the OCR gives it: each word 10 px a letter, 6 px between words. */
const line = (text: string, x: number, y: number, unique = false): ScreenLine => {
  let at = x;
  const words = text.split(" ").map((w) => { const word = { text: w, x: at, width: w.length * 10 }; at += word.width + 6; return word; });
  return { text, x, y, width: at - 6 - x, height: H, words, unique };
};
const values = { "Divine Orb": 300, "Exalted Orb": 1, "Greater Exalted Orb": 8, "Chaos Orb": 11, "Uncut Skill Gem (Level 19)": 40 };
const u = (name: string, base: string, exalted: number, listings = 50) => ({ name, base, exalted, listings, change: 0, days: [], page: "" });
const uniques: UniqueSnapshot = { league: "L", fetchedAt: 0, items: [
  u("Headhunter", "Heavy Belt", 104400), u("Meginord's Girdle", "Heavy Belt", 2), u("Ryslatha's Coil", "Heavy Belt", 999999, 1),
  u("Mageblood", "Utility Belt", 126000), u("Runeseeker's Call", "Runic Fork", 500, 5), u("Runeseeker's Call", "Runemastered Runic Fork", 900, 60),
] };
const units = { exalted: 1, divine: 300 };
const read = (...lines: ScreenLine[]) => groundPrices(lines, values, uniques, units).map(({ name, value, unidentified, count }) => ({ name, value, unidentified, count }));

describe("exactPrices", () => {
  const rates = { exalted: 1, divine: 300, chaos: 11 };
  const say = (value: number, units: object = rates) => exactPrices(value, units).map((p) => `${p.amount} ${p.currency}`);
  it("counts in Exalted and Chaos Orbs, in Divine Orbs from two up", () => {
    expect(say(5)).toEqual(["5 exalted", "0.45 chaos"]);
    expect(say(599)).toEqual(["599 exalted", "54.45 chaos"]);
    expect(say(600)).toEqual(["2 divine"]);
    expect(say(1000)).toEqual(["3.33 divine"]);
    expect(say(12.5)).toEqual(["12.5 exalted", "1.14 chaos"]);
    expect(say(0.05)).toEqual(["0.05 exalted", "<0.01 chaos"]);
  });
  it("leaves out a currency without a rate, and says nothing without a price", () => {
    expect(say(5, { exalted: 1 })).toEqual(["5 exalted"]);
    expect(say(5, {})).toEqual([]);
    expect(say(0)).toEqual([]);
    expect(say(NaN)).toEqual([]);
  });
});

describe("splitLabels", () => {
  it("separates two items side by side that the OCR read as one line", () => {
    const a = line("Exalted Orb", 100, 50), b = line("Chaos Orb", 260, 50);
    const joined = { ...a, text: "Exalted Orb Chaos Orb", width: b.x + b.width - a.x, words: [...a.words!, ...b.words!] };
    expect(splitLabels([joined]).map((l) => [l.text, l.x, l.width])).toEqual([["Exalted Orb", 100, a.width], ["Chaos Orb", 260, b.width]]);
  });
  it("keeps a single name whole", () => {
    expect(splitLabels([line("Greater Exalted Orb", 10, 10)])).toHaveLength(1);
  });
});

describe("groundPrices", () => {
  it("prices what is on the ground, stacks included", () => {
    expect(read(line("Divine Orb", 0, 0), line("3x Greater Exalted Orb", 400, 90), line("Uncut Skill Gem (Level 19)", 50, 200))).toEqual([
      { name: "Divine Orb", value: 300, unidentified: false, count: 1 },
      { name: "Greater Exalted Orb", value: 24, unidentified: false, count: 3 },
      { name: "Uncut Skill Gem (Level 19)", value: 40, unidentified: false, count: 1 },
    ]);
  });
  it("leaves out a name inside a sentence (chat, a tooltip)", () => {
    expect(read(line("WTS Divine Orb cheap whisper me", 0, 0), line("Drops a Chaos Orb on death", 0, 60))).toEqual([]);
  });
  it("calls an unidentified unique by its base, even when only one is known", () => {
    expect(read(line("Heavy Belt", 0, 0, true))).toEqual([{ name: "Heavy Belt", value: 104400, unidentified: true, count: 1 }]);
    expect(read(line("Utility Belt", 0, 0, true))).toEqual([{ name: "Utility Belt", value: 126000, unidentified: true, count: 1 }]);
  });
  it("never takes an ordinary base for a unique", () => {
    expect(read(line("Heavy Belt", 0, 0))).toEqual([]);
  });
  it("prices an identified unique once, though its base is written under it", () => {
    expect(read(line("Headhunter", 0, 0, true), line("Heavy Belt", 0, 22, true))).toEqual([{ name: "Headhunter", value: 104400, unidentified: false, count: 1 }]);
  });
  it("takes the base written under a name shared by several uniques", () => {
    expect(read(line("Runeseeker's Call", 0, 0, true), line("Runic Fork", 0, 22, true))[0].value).toBe(500);
    expect(read(line("Runeseeker's Call", 0, 0, true))[0].value).toBe(900);
  });
  it("works before the uniques' prices are known", () => {
    expect(groundPrices([line("Divine Orb", 0, 0)], values, null, units)).toHaveLength(1);
  });
});

describe("isRewardList", () => {
  const at = (x: number, y: number) => ({ x, y, width: 100, height: H });
  it("tells a list from items scattered on the ground", () => {
    expect(isRewardList([at(0, 0), at(0, 40), at(0, 80), at(900, 10)], 0)).toBe(true);
    expect(isRewardList([at(0, 0), at(300, 40), at(700, 80), at(900, 10)], 0)).toBe(false);
    expect(isRewardList([at(0, 0)], 1)).toBe(true);
    expect(isRewardList([at(0, 0)], 0)).toBe(false);
  });
});
