import { describe, expect, it } from "vitest";
import { likeness, repaired, words } from "./likeness";
import { column, listed, type ScreenLine } from "./lines";
import { matchNames, otherRewards } from "./name-match";

const read = (...texts: string[]): ScreenLine[] => texts.map((text, at) => ({ text, x: 100, y: at * 40, width: 300, height: 20 }));
const found = (texts: string[], names: string[]) => matchNames(read(...texts), names).map(({ name, count }) => `${count} ${name}`);

describe("likeness", () => {
  it("is of the letters that differ", () => {
    expect(likeness("rune", "rune")).toBe(1);
    expect(likeness("rune", "rane")).toBe(0.75);
    expect(likeness("rune", "runes")).toBe(likeness("runes", "rune"));
    expect(likeness("runes", "rune")).toBe(0.8);
    expect([likeness("", "rune"), likeness("ab", "cd")]).toEqual([0, 0]);
  });
  it("isn't worked out when the length says enough", () => {
    expect(likeness("abcd", "abcdefgh")).toBe(0.5);
    expect(likeness("abcd", "abcdefgh", 0.8)).toBe(0);
  });
  it("comes after what is often misread is put right", () => {
    expect(repaired("Phys1cal Damage 0f Fi5h|ng l0st")).toBe("Physlcal Damage of Fishlng lost");
    expect(repaired("10% of 105")).toBe("10% of 105");
    expect(words("Thane Myrk’s Rune (Level 3)")).toBe("thane myrks rune level");
  });
});

describe("the names read on the screen", () => {
  const ORBS = ["Exalted Orb", "Greater Exalted Orb", "Perfect Exalted Orb", "Divine Orb"];

  it("are found with letters misread, and how many there are", () => {
    expect(found(["GREATER EXALTED 0RB", "3x Greatcr Exaited Orb", "lx Divine Orb", "Choose one", "Exalted Orb x12"], ORBS))
      .toEqual(["1 Greater Exalted Orb", "3 Greater Exalted Orb", "1 Divine Orb", "12 Exalted Orb"]);
  });
  it("are found with spaces lost or added, or with other text around", () => {
    const names = ["Thane Myrk's Rune of Summer", "Rune of Summer", "Thane Leld's Rune of Spring"];
    expect(found(["1x Thane Myrk s Rune of Summer", "Thane MyrksRune 0f Summer", "you found Thane Leld's Rune of Spring here"], names))
      .toEqual(["1 Thane Myrk's Rune of Summer", "1 Thane Myrk's Rune of Summer", "1 Thane Leld's Rune of Spring"]);
  });
  it("have the number that was read", () => {
    const gems = ["Uncut Skill Gem (Level 1)", "Uncut Skill Gem (Level 12)", "Uncut Skill Gem (Level 9)", "Uncut Skill Gem (Level 19)"];
    expect(found(["lx Uncut Skill Gem (Level 19)", "Uncut Skill Gem"], gems)).toEqual(["1 Uncut Skill Gem (Level 19)"]);
  });
  it("come from top to bottom, and never from a text too short to say", () => {
    const lines = read("Divine Orb", "Exalted Orb").reverse();
    expect(matchNames(lines, ORBS).map(({ name }) => name)).toEqual(["Divine Orb", "Exalted Orb"]);
    expect(found(["orb", "a bow", ""], ["Bow", "Orb"])).toEqual([]);
  });
});

/** As the page of the runes' combinations has them. */
describe("rewards that are gems", () => {
  const GEMS = ["Support: Healing Runes", "Skill: Skyfall", "Skill: Triskelion Cascade", "Skill: Leylines"];
  it("aren't the runes of the same name", () => {
    expect(found(GEMS, ["Healing Runes", "Skyfall", "Leylines (Level 16)"])).toEqual([]);
    expect(found(GEMS, GEMS)).toEqual(GEMS.map((name) => `1 ${name}`));
  });
  it("are rewards all the same, as other things without a price are", () => {
    const lines = read("Skill: Skyfall", "2x Mystery Thing", "1x Divine Orb", "Rewards");
    expect(otherRewards(lines, matchNames(lines, ["Divine Orb"])).map(({ text }) => text)).toEqual(["Skill: Skyfall", "2x Mystery Thing"]);
  });
});

describe("a list on the screen", () => {
  const box = (x: number, y: number, width: number) => ({ x, y, width, height: 20 });
  const map = box(1700, 60, 150);
  const list = [box(270, 170, 280), box(360, 220, 190), box(420, 270, 130)];
  it("is what ends one above the other", () => {
    expect(column([map, ...list])).toEqual(list);
    expect(listed([map, ...list])).toEqual(list);
    expect(column([])).toEqual([]);
  });
  it("isn't two lines", () => {
    expect(listed([map, list[0]])).toEqual([map, list[0]]);
  });
});
