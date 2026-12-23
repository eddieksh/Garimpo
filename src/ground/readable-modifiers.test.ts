import { describe, expect, it } from "vitest";
import type { ModData } from "../data/game-data";
import modData from "../data/mod-data.json";
import { readItem } from "../item/item";
import { matchModifiers } from "./modifier-match";
import { canHaveModifiers, modifiersToRead } from "./readable-modifiers";

const data = modData as unknown as ModData;
/** As read at the Well of Souls. */
const CHOICES = ["1.2 LIFE REGENERATION PER SECOND", "10% INCREASED MANA COST EFFICIENCY", "+5 TO INTELLIGENCE"];
const read = (...texts: string[]) => texts.map((text, at) => ({ text, x: 300, y: 100 * at, width: 376, height: 24 }));
const omen = readItem(["Item Class: Omen", "Rarity: Currency", "Omen of Light", "--------", "Stack Size: 1/10"].join("\n"))!;
const mask = readItem(["Item Class: Helmets", "Rarity: Rare", "Grim Visage", "Faridun Mask", "--------", "Item Level: 5"].join("\n"))!;
const ranks = (item: typeof mask | null, ...texts: string[]) => {
  const lines = read(...texts);
  return matchModifiers(lines, modifiersToRead(item, lines, data)).map(({ rank }) => rank);
};

describe("the modifiers looked for on the screen", () => {
  it("are the item's, whatever its level", () => {
    expect(ranks(mask, ...CHOICES)).toEqual([8, 1, 9]);
  });
  it("are those of the base named there, when no item was taken, or one that can't have any", () => {
    expect([canHaveModifiers(mask, data), canHaveModifiers(omen, data)]).toEqual([true, false]);
    for (const item of [null, omen]) expect(ranks(item, "FARIDUN MASK", ...CHOICES)).toEqual([8, 1, 9]);
  });
  it("are all of them when nothing is known", () => {
    expect(ranks(null, ...CHOICES)).toHaveLength(3);
    expect(modifiersToRead(null, [], data).length).toBeGreaterThan(modifiersToRead(mask, [], data).length);
  });
});
