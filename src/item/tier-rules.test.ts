import { describe, expect, it } from "vitest";
import { modData } from "../data/mod-data";
import rareGloves from "./fixtures/rare-gloves.txt?raw";
import { readItem } from "./item";
import { gradeOf, itemGrades, modTypes, NO_RULES, ruleClasses, ruleFamilies, ruleFor, withRule, type ItemRule, type RuleRanges } from "./tier-rules";

const GLOVES = readItem(rareGloves)!;
const LIFE = "# to maximum life", FIRE = "#% to fire resistance";
const rule = (ranges: RuleRanges, type = LIFE, itemClass = ""): ItemRule => ({ type, itemClass, ...ranges });
const holding = (text: string) => GLOVES.mods.findIndex(({ lines }) => lines.join().includes(text));

describe("the colour of a tier", () => {
  const colours = (ranges: RuleRanges | undefined, ...tiers: (number | undefined)[]) => tiers.map((tier) => gradeOf(ranges && rule(ranges), tier));
  it("is that of the range it is in", () => {
    expect(colours({ good: [1, 1], fair: [2, 4], low: [8, 9] }, 1, 2, 4, 5, 8, 10)).toEqual(["good", "fair", "fair", undefined, "low", undefined]);
  });
  it("is every tier's for a mark without a range, unless another has its own", () => {
    expect(colours({ low: [] }, 1, 9)).toEqual(["low", "low"]);
    expect(colours({ low: [], good: [1, 1] }, 1, 2)).toEqual(["good", "low"]);
  });
  it("is none without a rule or a tier", () => {
    expect([colours(undefined, 1), colours({ low: [] }, undefined)]).toEqual([[undefined], [undefined]]);
  });
});

describe("the rule that counts", () => {
  const rules = [rule({ good: [1, 2] }), rule({ good: [1, 4] }, LIFE, "Helmets")];
  it("is the one for all, the item type's, or the first it has", () => {
    const found = (mode: "global" | "exceptions" | "perType", itemClass: string) => ruleFor({ mode, rules }, LIFE, itemClass)?.good;
    expect(found("global", "Helmets")).toEqual([1, 2]);
    expect([found("exceptions", "Helmets"), found("exceptions", "Gloves")]).toEqual([[1, 4], [1, 2]]);
    expect([found("perType", "Helmets"), found("perType", "Gloves")]).toEqual([[1, 4], undefined]);
    expect(ruleFor(undefined, LIFE, "Gloves")).toBeUndefined();
  });
  it("changes by what is set, and goes with the last of it", () => {
    let now = withRule(NO_RULES, LIFE, "", { good: [1, 1], low: [9, 8] });
    expect(now.rules).toEqual([rule({ good: [1, 1], low: [8, 9] })]);
    now = withRule(now, LIFE, "", { low: [7, 9], good: null } as unknown as RuleRanges);
    expect(now.rules).toEqual([rule({ low: [7, 9] })]);
    const cleared = [{ low: null }, null].map((change) => withRule(now, LIFE, "", change as unknown as RuleRanges).rules);
    expect(cleared).toEqual([[], []]);
    expect(withRule(now, LIFE, "Helmets", { score: 6 }).rules).toEqual([...now.rules, rule({ score: 6 }, LIFE, "Helmets")]);
    expect(NO_RULES.rules).toEqual([]);
  });
});

it("a copied item's modifiers are coloured by their families", () => {
  // One of two lines is a family of its own.
  expect(modTypes(GLOVES, modData)[holding("maximum Life")]).toBe("#% increased evasion and energy shield / # to maximum life");
  expect(modTypes(GLOVES, modData)[holding("Fire Resistance")]).toBe(FIRE);
  const grades = itemGrades(GLOVES, modData, { mode: "global", rules: [rule({ good: [1, 2], low: [5, 8] }, FIRE)] });
  expect(grades).toEqual(GLOVES.mods.map((_, place) => (place === holding("Fire Resistance") ? "low" : undefined)));
});

describe("the families there are to choose from", () => {
  const FAMILIES = ruleFamilies(modData);
  it("tell on which items they are, and how many tiers they have", () => {
    const life = FAMILIES.find(({ type }) => type === LIFE)!;
    expect(life).toMatchObject({ text: "# to maximum Life", classes: expect.arrayContaining(["Helmets", "Gloves"]) });
    expect(life.tiers).toBeGreaterThan(5);
    const classes = ruleClasses(modData);
    expect(classes).toContain("Body Armours");
    expect(FAMILIES.flatMap((family) => family.classes).filter((one) => !classes.includes(one))).toEqual([]);
  });
  it("are one for each text, though the game has several", () => {
    expect(new Set(FAMILIES.map(({ type }) => type)).size).toBe(FAMILIES.length);
    expect(FAMILIES.filter(({ text }) => text === "# to Accuracy Rating").map(({ classes }) => classes)).toEqual([expect.arrayContaining(["Gloves", "Bows"])]);
  });
});
