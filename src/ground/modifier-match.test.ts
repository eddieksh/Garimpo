import { describe, expect, it } from "vitest";
import type { ModData } from "../data/game-data";
import modData from "../data/mod-data.json";
import { readItem } from "../item/item";
import { desecratedMods, type ModFamily } from "../item/pools";
import type { ScreenLine } from "./lines";
import { matchModifiers, tiersOf, wording } from "./modifier-match";

const data = modData as unknown as ModData;
const families = (itemClass: string, base: string): ModFamily[] => {
  const pool = desecratedMods(readItem(["Item Class: " + itemClass, "Rarity: Rare", "Some Name", base, "--------", "Item Level: 100"].join("\n"))!, data)!;
  return [...pool.prefixes, ...pool.suffixes];
};
const DAGGER = families("Daggers", "Bloodletting Dagger");
const read = (...texts: string[]): ScreenLine[] => texts.map((text, at) => ({ text, x: 100 - at, y: at * 40, width: 300, height: 20 }));

describe("a modifier's wording", () => {
  it.each([
    ["+(25-27) to Dexterity", "# to dexterity", [[25, 27]]],
    ["Adds (16-21) to (28-35) Physical Damage", "adds # to # physical damage", [[16, 21], [28, 35]]],
    ["(-15--10)% to Cold Resistance", "#% to cold resistance", [[-15, -10]]],
    ["-13(-15--10)% to Cold Resistance", "#% to cold resistance", [[-13, -13]]],
    ["111(110-134)% increased Physical Damage", "#% increased physical damage", [[111, 111]]],
    ["LEECHES 5,13% OF PHYSICAL DAMAGE", "leeches #% of physical damage", [[5.13, 5.13]]],
    ["Adds 10-20 Fire Damage", "adds # fire damage", [[10, 10], [20, 20]]],
    ["Onslaught", "onslaught", []],
  ])("%s", (line, text, values) => {
    expect(wording(line)).toEqual({ text, values });
  });
});

describe("the modifiers read on the screen", () => {
  it("are found among the rest, letters misread, with their tier", () => {
    const family = DAGGER.find((one) => /^\([\d-]+\)% increased Physical Damage$/.test(tiersOf(one)[0].text))!;
    const second = tiersOf(family)[1];
    const [low] = wording(second.text).values[0];
    const found = matchModifiers(read("Well of Souls", `${low}% lncreased Physlcal Damage`, "Choose one"), DAGGER);
    expect(found).toEqual([{ x: 99, y: 40, width: 300, height: 20, text: `${low}% lncreased Physlcal Damage`, family, tier: second, rank: 2, roll: 0 }]);
  });

  it("are the Well of Souls' three, those of a lord too", () => {
    const found = matchModifiers(read("+2 TO LEVEL OF ALL MELEE SKILLS", "15% INCREASED COST EFFICIENCY OF ATTACKS", "LEECHES 5.13% OF PHYSICAL DAMAGE AS MANA"), DAGGER);
    expect(found.map(({ rank, family }) => [rank, family.lord])).toEqual([[3, undefined], [1, "Kurgal"], [4, undefined]]);
  });

  it("have all their lines, one under the other, and the place of both", () => {
    const double = DAGGER.find((one) => tiersOf(one)[0].text.includes("\n"))!;
    const lines = read(...tiersOf(double)[0].text.replace(/\((\d+)-\d+\)/g, "$1").split("\n"));
    const [found, ...more] = matchModifiers(lines, DAGGER);
    expect(more).toEqual([]);
    expect(found).toMatchObject({ family: double, rank: 1, x: 99, y: 0, width: 301 });
  });

  it("have no tier when no tier can have the value read", () => {
    const [found] = matchModifiers(read("9999% increased Physical Damage"), DAGGER);
    expect(found.text).toBe("9999% increased Physical Damage");
    expect([found.tier, found.rank, found.roll]).toEqual([undefined, undefined, undefined]);
  });

  it("aren't seen where there are none", () => {
    expect(matchModifiers(read("Support Garimpo", "Inventory", "12"), DAGGER)).toEqual([]);
  });
});
