import { expect, it } from "vitest";
import modData from "../data/mod-data.json";
import type { ModData } from "../data/game-data";
import rareGloves from "../item/fixtures/rare-gloves.txt?raw";
import { readItem } from "../item/item";
import { DEFAULT_TRADE_OPTIONS } from "./search-options";
import { lineValue } from "./stat-lines";
import { presetPicks } from "./trade-query";
import { tradeRows } from "./trade-rows";

const data = modData as unknown as ModData;
const gloves = readItem(rareGloves)!;

it("reads the first number of a line, or the middle of what it adds", () => {
  expect(lineValue("-13(-15--10)% to Fire Resistance")).toEqual({ value: -13, range: [-15, -10] });
  expect(lineValue("Adds 9(5-9) to 15(9-15) Fire Damage")).toEqual({ value: 12, range: [7, 12] });
  expect(lineValue("Adds 1-3 Lightning Damage").value).toBe(2);
  expect(lineValue("Cannot be Frozen")).toEqual({});
});

it("asks for a rune's \"reduced\" as for a modifier's: as low, or lower", () => {
  const line = "25% reduced Attribute Requirements";
  for (const item of [{ ...gloves, runes: [line] }, { ...gloves, mods: [{ kind: "suffix" as const, tags: [], lines: [line] }], runes: [] }]) {
    const found = tradeRows(item, data);
    const { key, value } = found.rows.find(({ label }) => label === line)!;
    expect(value).toBe(-25);
    expect(presetPicks(found, "base", DEFAULT_TRADE_OPTIONS)[key]).toEqual({ checked: false, max: -23 });
  }
});

it("adds no amount the item doesn't say to a total", () => {
  const item = { ...gloves, mods: [{ kind: "suffix" as const, tags: [], lines: ["+2 to all Attributes per Level"] }], runes: [] };
  expect(tradeRows(item, data).rows.filter(({ group }) => group === "total")).toEqual([]);
});
