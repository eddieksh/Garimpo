import { describe, expect, it } from "vitest";
import { modData } from "../data/mod-data";
import magicSword from "../item/fixtures/magic-sword.txt?raw";
import rareGloves from "../item/fixtures/rare-gloves.txt?raw";
import { readItem } from "../item/item";
import { possibleMods, weightsEstimated, type ModFamily } from "../item/pools";
import { chaosChances, familyChances, familyKey, formatChance, mergeChances, tierShares, type Chances, type ChaosSide } from "./chances";

/** "prefix:Life", with the weight of each of its tiers. */
function family(key: string, ...weights: (number | undefined)[]): ModFamily {
  const [kind, type] = key.split(":") as [ModFamily["kind"], string];
  const tiers = weights.map((weight, place) => ({ tier: place + 1, name: "", level: 1, text: "", weight }));
  return { kind, type, tiers, allTiers: tiers };
}
const LIFE = family("prefix:Life", 400, 600), SPEED = family("suffix:Speed", 1000), ODD = family("prefix:Odd", undefined);
const chancesOf = (chances: Chances | null) => chances && Object.fromEntries([...chances.families].map(([key, { chance }]) => [key, chance && +chance.toFixed(4)]));

describe("when one modifier is added", () => {
  it("each family has its share of the weights", () => {
    expect(chancesOf(familyChances([LIFE, SPEED, family("suffix:Mana", 1000, 1000)]))).toEqual({ "prefix:Life": 0.25, "suffix:Speed": 0.25, "suffix:Mana": 0.5 });
    expect([...tierShares(LIFE)]).toEqual([[1, 0.4], [2, 0.6]]);
  });
  it("one without a weight has no chance to show, and the others are called incomplete", () => {
    const chances = familyChances([LIFE, ODD, family("suffix:Half", 1000, undefined)])!;
    expect(chancesOf(chances)).toEqual({ "prefix:Life": 0.5, "prefix:Odd": undefined, "suffix:Half": 0.5 });
    expect([chances.incomplete, chances.families.get("suffix:Half")!.partial, familyChances([LIFE])!.incomplete]).toEqual([true, true, false]);
    expect([familyChances([ODD]), familyChances([]), tierShares(ODD).size]).toEqual([null, null, 0]);
  });
  it("those of a real item make 1, even where the weights are those of other items", () => {
    for (const [copy, estimated] of [[rareGloves, false], [magicSword, true]] as const) {
      const { baseName, prefixes, suffixes } = possibleMods(readItem(copy)!, modData)!;
      expect(weightsEstimated(baseName, modData)).toBe(estimated);
      const { families } = familyChances([...prefixes, ...suffixes])!;
      expect([...families.values()].reduce((all, { chance = 0 }) => all + chance, 0)).toBeCloseTo(1);
      expect(families.has(familyKey(prefixes[0]!))).toBe(true);
    }
  });
});

describe("with a Chaos Orb", () => {
  const side = (one: ModFamily, used: number, removable = used): ChaosSide => ({ families: [one], used, max: 3, removable });
  it("depends on which side loses one", () => {
    // A prefix goes 3 times in 5, and either side can take the new one; a suffix goes 2 in 5, and only suffixes have room.
    expect(chancesOf(chaosChances({ prefix: side(LIFE, 3), suffix: side(SPEED, 2) }))).toEqual({ "prefix:Life": 0.3, "suffix:Speed": 0.7 });
    expect(chancesOf(chaosChances({ prefix: side(LIFE, 3), suffix: side(SPEED, 3) }))).toEqual({ "prefix:Life": 0.5, "suffix:Speed": 0.5 });
  });
  it("what can't go makes no room", () => {
    const sides = { prefix: side(LIFE, 3, 0), suffix: side(SPEED, 3) };
    expect(chancesOf(chaosChances(sides))).toEqual({ "prefix:Life": 0, "suffix:Speed": 1 });
    expect(chancesOf(chaosChances(sides, ["suffix"]))).toEqual({ "suffix:Speed": 1 });
    expect(chaosChances({ prefix: side(LIFE, 3, 0), suffix: side(SPEED, 3, 0) })).toBeNull();
  });
});

it("two sides can be put together", () => {
  const [one, other] = [familyChances([LIFE]), familyChances([SPEED, family("suffix:Odd", undefined)])];
  expect(mergeChances(one, other)).toEqual({ families: new Map([...one!.families, ...other!.families]), incomplete: true });
  expect([mergeChances(one, null), mergeChances(null, other), mergeChances(null, null)]).toEqual([one, other, null]);
});

it("is shown with what matters of it", () => {
  expect([1, 0.1234, 0.0999, 0.0456, 0.001, 0.0004].map(formatChance)).toEqual(["100 %", "12 %", "10 %", "4.6 %", "0.1 %", "< 0.1 %"]);
});
