import { expect, it } from "vitest";
import { craftMethods } from "../craft/methods";
import { possibleMods } from "../item/pools";
import type { CopiedItem } from "../item/item";
import type { ModData } from "./game-data";
import bundled from "./mod-data.json";
import { once } from "./once";

const data = (): ModData => ({ ...(bundled as unknown as ModData) });

it("works it out once for the same data", () => {
  let times = 0;
  const count = once(() => ++times);
  const [one, other] = [data(), data()];
  expect([count(one), count(one), count(other)]).toEqual([1, 1, 2]);
});

it("newer data, put in the same object, is seen by all", () => {
  const all = data();
  const item = { itemClass: "Gloves", rarity: "Normal", baseType: "Bolstered Mitts", itemLevel: 80, mods: [], enchants: [], runes: [] } as unknown as CopiedItem;
  expect(possibleMods(item, all)!.prefixes.length).toBeGreaterThan(5);
  expect(craftMethods(all).some(({ name }) => name === "Essence of Tests")).toBe(false);
  const essence = { ...all.essences[0]!, name: "Essence of Tests" };
  Object.assign(all, { generatedAt: "2099-01-01", mods: [], essences: [essence] });
  expect(possibleMods(item, all)!.prefixes).toEqual([]);
  expect(craftMethods(all).some(({ name }) => name === "Essence of Tests")).toBe(true);
});
