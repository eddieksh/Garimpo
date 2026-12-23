import { describe, expect, it } from "vitest";
import modData from "../data/mod-data.json";
import type { ModData } from "../data/game-data";
import magicCoin from "../item/fixtures/magic-coin.txt?raw";
import rareBoots from "../item/fixtures/rare-boots.txt?raw";
import rareCrossbow from "../item/fixtures/rare-crossbow.txt?raw";
import rareGloves from "../item/fixtures/rare-gloves.txt?raw";
import uniqueBelt from "../item/fixtures/unique-belt.txt?raw";
import uniqueBody from "../item/fixtures/unique-body.txt?raw";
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

const rowsOf = (copy: string) => tradeRows(readItem(copy)!, data);
/** The site's id of the line that starts so. */
const idIn = (copy: string, label: string) => rowsOf(copy).rows.find((row) => row.label.startsWith(label))?.target.id;
/** With other lines after this one. */
function plus(copy: string, line: string, ...more: string[]) {
  expect(copy).toContain(line);
  return copy.replace(line, [line, ...more].join("\n"));
}

describe("the site has two of some modifiers: of the item itself, and of the character", () => {
  it("gloves have their own defences, but no attack of their own", () => {
    const copy = plus(rareGloves, "+24(21-25)% to Fire Resistance", "8% increased Attack Speed", "+120 to Accuracy Rating");
    expect(["8% increased Attack Speed", "+120 to Accuracy Rating", "+72(65-78) to Evasion Rating"].map((line) => idIn(copy, line))).toEqual(["explicit.stat_681332047", "explicit.stat_803737631", "explicit.stat_53045048"]);
  });
  it("a weapon has its own accuracy, but no defences", () => {
    const leech = "Leeches 5.49(5-5.9)% of Physical Damage as Mana";
    const copy = plus(rareCrossbow, leech, "+40 to Armour", "+20 to maximum Energy Shield");
    expect(["+40 to Armour", "+20 to maximum Energy Shield"].map((line) => idIn(copy, line))).toEqual(["explicit.stat_809229260", "explicit.stat_3489782002"]);
  });
  it("runes go by the same rule", () => {
    const gloves = plus(rareGloves, "+18% to Lightning Resistance (rune)", "+30 to Evasion Rating (rune)", "+50 to Accuracy Rating (rune)");
    const bow = rareCrossbow.replace(/(Item Level: 77\r?\n--------)/, "$1\n+50 to Accuracy Rating (rune)\n--------");
    expect([idIn(gloves, "+30 to Evasion"), idIn(gloves, "+50 to Accuracy"), idIn(bow, "+50 to Accuracy")]).toEqual(["rune.stat_53045048", "rune.stat_803737631", "rune.stat_691932474"]);
  });
  it("a shield has its own block and armour", () => {
    const shield = "Item Class: Shields\nRarity: Rare\nGrim Wall\nSplintered Tower Shield\n--------\nBlock chance: 26%\nArmour: 120 (augmented)\n--------\nItem Level: 70\n--------\n{ Prefix Modifier \"Reinforced\" (Tier: 3) — Defences, Armour }\n40% increased Armour\n{ Suffix Modifier \"of the Wall\" (Tier: 2) — Block }\n20% increased Block chance";
    expect([idIn(shield, "20% increased Block"), idIn(shield, "40% increased Armour")]).toEqual(["explicit.stat_2481353198", "explicit.stat_1062208444"]);
  });
});

describe("the rows of an item", () => {
  const { rows, unknown, category } = rowsOf(rareGloves);
  const row = (label: string) => rows.find((one) => one.label.startsWith(label))!;
  const byKey = (of: typeof rows, key: string) => of.find((one) => one.key === key)!;
  it("have all its lines, and the defences these are counted in", () => {
    expect([unknown, category]).toEqual([[], "armour.gloves"]);
    expect(gloves.defences).toEqual({ evasion: 402, energyShield: 127 });
    expect(byKey(rows, "d-ev")).toMatchObject({ value: 402, target: { kind: "equipment", id: "ev" } });
    // From two modifiers, 37% and 88%.
    expect(row("37(33-38)% increased Evasion and Energy Shield")).toMatchObject({ value: 125, partOf: ["d-ev", "d-es"] });
    expect(row("+72(65-78) to Evasion Rating").partOf).toEqual(["d-ev"]);
    expect(row("+36(33-41) to maximum Life").range).toEqual([33, 41]);
  });
  it("have the defences at 20% quality, as the site counts them", () => {
    // Seen there: 422 Evasion at 12% with 45% increased Evasion is 452. Quality multiplies the whole.
    const at12 = rowsOf(rareGloves.replace("Quality: +20% (augmented)", "Quality: +12% (augmented)")).rows;
    expect(byKey(at12, "d-ev")).toMatchObject({ value: Math.round((402 * 120) / 112), note: "Q20" });
  });
  it("have the site's totals", () => {
    expect(byKey(rows, "t-pseudo.pseudo_total_life")).toMatchObject({ value: 36, label: "total maximum Life" });
    // 24 of Fire, and 18 of Lightning from a rune.
    expect(byKey(rows, "t-pseudo.pseudo_total_elemental_resistance").value).toBe(42);
    // Seen there: Intelligence gives 2 Mana each. These have 77 Mana and 29 Intelligence.
    const boots = rowsOf(rareBoots).rows;
    expect([byKey(boots, "t-pseudo.pseudo_total_mana").value, byKey(boots, "t-pseudo.pseudo_total_life").value]).toEqual([135, 108]);
  });
  it("have a weapon's DPS", () => {
    const bow = rowsOf(rareCrossbow);
    expect([bow.unknown, bow.rows.some(({ group, target }) => group === "weapon" && target.id === "pdps")]).toEqual([[], true]);
  });
  it("have the runes, the skill and the fixed lines of a Unique", () => {
    const unique = rowsOf(uniqueBody);
    const find = (label: string) => unique.rows.find((one) => one.label.startsWith(label));
    expect([unique.unknown, rowsOf(uniqueBelt).unknown]).toEqual([[], []]);
    expect(find("+75 to maximum Life")).toMatchObject({ group: "rune", target: { id: "rune.stat_3299347043" }, value: 75 });
    expect(find("+18% to Lightning Resistance")).toMatchObject({ group: "rune" });
    expect(find("Grants Skill")).toMatchObject({ group: "skill", target: { id: "skill.withering_presence" }, value: 17 });
    expect(find("Curses you inflict can affect Hexproof Enemies")).toMatchObject({ group: "unique", target: { id: "explicit.stat_1367119630" }, flag: true });
    expect(find("Withered you inflict has infinite Duration")).toMatchObject({ target: { id: "explicit.stat_1354656031" } });
  });
  it("are of a base only the site has, too", () => {
    expect(rowsOf(magicCoin).base).toBe("Prospero's Coin");
  });
});
