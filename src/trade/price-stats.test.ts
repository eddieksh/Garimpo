// The price check's list and what it ticks, on the model of Exiled Exchange 2.
import { describe, expect, it } from "vitest";
import { modData } from "../data/mod-data";
import { readItem } from "../item/item";
import { presetPicks, tradeQuery, tradeSearch, uniqueMinimum } from "./trade-query";
import { tradeRows } from "./trade-rows";
import { DEFAULT_TRADE_OPTIONS as OPTIONS, type TradeOptions } from "./search-options";
import { statLines } from "./price-stats";
import rareGloves from "../item/fixtures/rare-gloves.txt?raw";
import rareBoots from "../item/fixtures/rare-boots.txt?raw";
import rareCrossbow from "../item/fixtures/rare-crossbow.txt?raw";
import rareWaystone from "../item/fixtures/rare-waystone.txt?raw";
import uniqueBelt from "../item/fixtures/unique-belt.txt?raw";
import uniqueHelmet from "../item/fixtures/unique-helmet.txt?raw";

const list = (text: string, options: Partial<TradeOptions> = {}) => {
  const item = readItem(text)!;
  const found = tradeRows(item, modData);
  const lines = statLines(found, { ...OPTIONS, ...options });
  const labels = (keep: (l: (typeof lines)[number]) => boolean) => lines.filter(keep).map((l) => l.row.label);
  return { item, found, lines, ticked: labels((l) => l.tick), main: labels((l) => l.place === "main"), hidden: labels((l) => l.place === "hidden"), parts: labels((l) => l.place === "part") };
};
const ring = (...mods: string[]) => ["Item Class: Rings", "Rarity: Rare", "Grim Turn", "Ruby Ring", "--------", "Item Level: 80", "--------", ...mods].join("\n");

describe("what is asked for", () => {
  it.each([["gloves", rareGloves], ["boots", rareBoots], ["crossbow", rareCrossbow]])("%s: never the same thing twice", (_, text) => {
    const { lines } = list(text);
    const ticked = new Set(lines.filter((l) => l.tick).map((l) => l.row.key));
    for (const l of lines) if (l.tick) expect(l.row.partOf?.some((k) => ticked.has(k)) ?? false, l.row.label).toBe(false);
    // Every row has one place, and a modifier counted elsewhere is out of the list.
    expect(lines.filter((l) => l.place === "main" && l.row.partOf?.length)).toEqual([]);
  });

  it("gloves: defences, life and resistances as totals, from 90 %, and no more", () => {
    const { ticked, item } = list(rareGloves);
    expect(ticked).toEqual(["Evasion Rating", "Energy Shield", "total maximum Life", "total Elemental Resistance"]);
    const q = (tradeSearch(item, modData).query as any).query;
    expect(q.filters.equipment_filters.filters).toEqual({ ev: { min: 361 }, es: { min: 114 } });
    expect(q.stats[0].filters.map((f: any) => [f.id, f.value.min])).toEqual(expect.arrayContaining([["pseudo.pseudo_total_life", 32], ["pseudo.pseudo_total_elemental_resistance", 37]]));
    expect(q.stats[0].filters).toHaveLength(2);
  });

  it("one resistance is searched as resistance, whichever its element", () => {
    const { ticked } = list(ring('{ Suffix Modifier "of the Kiln" (Tier: 5) — Elemental, Fire, Resistance }', "+24(21-25)% to Fire Resistance"));
    expect(ticked).toEqual(["total Elemental Resistance"]);
  });

  it("a resistance from a rune only is not asked for; attributes neither, however good", () => {
    const boots = list(rareGloves.replace("+24(21-25)% to Fire Resistance", "+30(28-30) to Dexterity").replace("(Tier: 5)", "(Tier: 1)"));
    expect(boots.hidden).toContain("total Elemental Resistance");
    expect(boots.ticked).not.toContain("total to Dexterity");
    expect(boots.main).toContain("total to Dexterity");
  });

  it("movement speed always counts, light radius never", () => {
    const { ticked, hidden } = list(rareBoots.replace(/Suffix Modifier "([^"]*)" \(Tier: \d+\)/, 'Suffix Modifier "$1" (Tier: 1)') + '\n{ Suffix Modifier "of Light" (Tier: 1) }\n15% increased Light Radius\n{ Prefix Modifier "Runner" (Tier: 5) }\n10% increased Movement Speed');
    expect(ticked.some((l) => l.includes("Movement Speed"))).toBe(true);
    expect(hidden.some((l) => l.includes("Light Radius"))).toBe(true);
  });

  it("a weapon by its DPS: its main damage, not the other one", () => {
    const { ticked, parts, lines } = list(rareCrossbow);
    expect(ticked).toContain("Physical DPS");
    expect(parts.length).toBeGreaterThan(0);
    for (const l of lines.filter((x) => x.place === "hidden")) expect(l.why).toBeTruthy();
  });

  it("nothing stands out: the best tiers, so that the search is never empty", () => {
    const { ticked } = list(ring('{ Prefix Modifier "A" (Tier: 7) }', "+20(15-24) to maximum Mana", '{ Suffix Modifier "B" (Tier: 4) }', "10(8-12)% increased Rarity of Items found"), { bestTiers: 1 });
    expect(ticked).toEqual(["10(8-12)% increased Rarity of Items found"]);
  });

  it("with room left, the other good modifiers count, best tier first, up to four in all", () => {
    const { ticked } = list(ring(
      '{ Prefix Modifier "A" (Tier: 3) — Life }', "+80(70-84) to maximum Life",
      '{ Prefix Modifier "B" (Tier: 2) }', "+100(90-110) to maximum Mana",
      '{ Prefix Modifier "C" (Tier: 1) }', "+150(140-160) to Accuracy Rating",
      '{ Suffix Modifier "D" (Tier: 2) }', "18(15-19)% increased Rarity of Items found",
      '{ Suffix Modifier "E" (Tier: 1) }', "20(18-20)% increased Cast Speed",
    ));
    expect(ticked).toHaveLength(4);
    expect(ticked).toEqual(expect.arrayContaining(["total maximum Life", "+150(140-160) to Accuracy Rating", "20(18-20)% increased Cast Speed"]));
  });

  it("all or none, when the options say so", () => {
    const all = list(rareGloves, { startTicks: "all" });
    expect(all.ticked).toEqual(all.main);
    expect(list(rareGloves, { startTicks: "none" }).ticked).toEqual([]);
  });

  it("the base tab ticks nothing", () => {
    const { found } = list(rareGloves);
    expect(Object.values(presetPicks(found, "base", OPTIONS)).filter((p) => p.checked)).toEqual([]);
  });
});

describe("uniques", () => {
  it("few rolled values: searched, the margin being a share of the roll range", () => {
    expect(uniqueMinimum(295, [200, 300], 90)).toBe(285);
    expect(uniqueMinimum(300, [200, 300], 90)).toBe(300);
    expect(uniqueMinimum(203, [200, 300], 90)).toBe(200);
    expect(uniqueMinimum(-13, [-15, -10], 90)).toBe(-14);
    expect(uniqueMinimum(2, [1, 2], 90)).toBe(2);
    const { ticked, found, parts } = list(uniqueHelmet);
    expect(ticked.length).toBeGreaterThan(0);
    expect(ticked.length).toBeLessThanOrEqual(3);
    expect(parts).toContain("295(200-300)% increased Armour");
    const picks = presetPicks(found, "similar", OPTIONS);
    expect(found.rows.filter((r) => picks[r.key]!.checked).map((r) => r.label)).toEqual(expect.arrayContaining(ticked));
  });

  it("many rolled values: its name only, unless the options say all", () => {
    expect(list(uniqueBelt).main.length).toBeGreaterThan(3);
    expect(list(uniqueBelt).ticked).toEqual([]);
    expect(list(uniqueBelt, { uniqueTicks: "all" }).ticked.length).toBeGreaterThan(3);
    expect(list(uniqueHelmet, { uniqueTicks: "none" }).ticked).toEqual([]);
  });
});

it("a waystone is compared with those of its tier, without its modifiers", () => {
  const { item, found, ticked } = list(rareWaystone);
  expect(ticked).toEqual([]);
  const q = (tradeQuery(found, presetPicks(found, "similar", OPTIONS), OPTIONS, item) as any).query;
  expect(q.type).toBe(found.base);
  expect(q.filters.type_filters.filters.category).toBeUndefined();
});

it("a Corrupted item is compared with those that are not too, any other with those only", () => {
  const item = readItem(rareGloves)!;
  const misc = (i: typeof item) => (tradeSearch(i, modData).query as any).query.filters.misc_filters;
  expect(misc(item)).toEqual({ filters: { corrupted: { option: "false" } } });
  expect(misc({ ...item, corrupted: true })).toBeUndefined();
});
