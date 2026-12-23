import { describe, expect, it } from "vitest";
import modData from "../data/mod-data.json";
import { readItem } from "../item/item";
import type { ModData } from "../data/game-data";
import { DEFAULT_TRADE_OPTIONS, type TradeOptions } from "./search-options";
import { presetPicks, tradeQuery, tradeSearch, tradeUrl } from "./trade-query";
import { tradeRows } from "./trade-rows";

/** Whatever the install defaults are. What is ticked at first: price-stats.test.ts. */
const OPTIONS = { ...DEFAULT_TRADE_OPTIONS, minPercent: 90 };
import magicCoin from "../item/fixtures/magic-coin.txt?raw";
import uniqueBelt from "../item/fixtures/unique-belt.txt?raw";
import uniqueBody from "../item/fixtures/unique-body.txt?raw";
import rareGloves from "../item/fixtures/rare-gloves.txt?raw";
import rareBoots from "../item/fixtures/rare-boots.txt?raw";
import rareCrossbow from "../item/fixtures/rare-crossbow.txt?raw";

const data = modData as unknown as ModData;
type Query = { query: Record<string, any> };

describe("tradeRows", () => {
  const gloves = readItem(rareGloves)!;
  const found = tradeRows(gloves, data);
  const row = (key: string) => found.rows.find((r) => r.key === key)!;
  const byLabel = (label: string) => found.rows.find((r) => r.label.startsWith(label))!;

  it("searches attack speed and accuracy on gloves as global stats, the defences as local", () => {
    const text = rareGloves
      .replace("+24(21-25)% to Fire Resistance", "+24(21-25)% to Fire Resistance\n8% increased Attack Speed\n+120 to Accuracy Rating");
    const rows = tradeRows(readItem(text)!, data).rows;
    const id = (label: string) => rows.find((r) => r.label.startsWith(label))?.target;
    expect(id("8% increased Attack Speed")).toEqual({ kind: "stat", id: "explicit.stat_681332047" });
    expect(id("+120 to Accuracy Rating")).toEqual({ kind: "stat", id: "explicit.stat_803737631" });
    expect(id("+72(65-78) to Evasion Rating")).toEqual({ kind: "stat", id: "explicit.stat_53045048" });
  });

  it("searches a rune's local stats with the local id, its other stats with the global one", () => {
    const gloveRunes = rareGloves.replace("+18% to Lightning Resistance (rune)", "+30 to Evasion Rating (rune)\n+50 to Accuracy Rating (rune)");
    const gRows = tradeRows(readItem(gloveRunes)!, data).rows;
    const g = (label: string) => gRows.find((r) => r.label.startsWith(label))?.target;
    expect(g("+30 to Evasion Rating")).toEqual({ kind: "stat", id: "rune.stat_53045048" });
    expect(g("+50 to Accuracy Rating")).toEqual({ kind: "stat", id: "rune.stat_803737631" });
    const bowRunes = rareCrossbow.replace(/Item Level: 77\r?\n--------/, "Item Level: 77\n--------\n+50 to Accuracy Rating (rune)\n--------");
    const bRows = tradeRows(readItem(bowRunes)!, data).rows;
    expect(bRows.find((r) => r.label.startsWith("+50 to Accuracy Rating"))?.target).toEqual({ kind: "stat", id: "rune.stat_691932474" });
  });

  it("searches a shield's block and armour as local stats", () => {
    const shield = [
      "Item Class: Shields", "Rarity: Rare", "Grim Wall", "Splintered Tower Shield", "--------",
      "Block chance: 26%", "Armour: 120 (augmented)", "--------", "Item Level: 70", "--------",
      "{ Prefix Modifier \"Reinforced\" (Tier: 3) — Defences, Armour }", "40% increased Armour",
      "{ Suffix Modifier \"of the Wall\" (Tier: 2) — Block }", "20% increased Block chance",
    ].join("\n");
    const rows = tradeRows(readItem(shield)!, data).rows;
    const id = (label: string) => rows.find((r) => r.label.startsWith(label))?.target;
    expect(id("20% increased Block chance")).toEqual({ kind: "stat", id: "explicit.stat_2481353198" });
    expect(id("40% increased Armour")).toEqual({ kind: "stat", id: "explicit.stat_1062208444" });
  });

  it("searches items needing at most the item's level when asked", () => {
    const bow = readItem(rareCrossbow)!;
    expect(bow.requiredLevel).toBe(75);
    const found = tradeRows(bow, data);
    const picks = presetPicks(found, "similar", OPTIONS);
    const filters = (q: object) => (q as Query).query.filters;
    expect(filters(tradeQuery(found, picks, OPTIONS, bow)).req_filters).toBeUndefined();
    expect(filters(tradeQuery(found, picks, { ...OPTIONS, maxRequiredLevel: 68 }, bow)).req_filters).toEqual({ filters: { lvl: { max: 68 } } });
    expect(readItem(rareGloves.replace("Requires: Level 61, 42 Dex, 42 Int", "Requirements:\nLevel: 61\nDex: 42"))!.requiredLevel).toBe(61);
  });

  it("searches defences on a weapon as global stats", () => {
    const text = rareCrossbow.replace("Leeches 5.49(5-5.9)% of Physical Damage as Mana", "Leeches 5.49(5-5.9)% of Physical Damage as Mana\n+40 to Armour\n+20 to maximum Energy Shield");
    const rows = tradeRows(readItem(text)!, data).rows;
    const id = (label: string) => rows.find((r) => r.label.startsWith(label))?.target;
    expect(id("+40 to Armour")).toEqual({ kind: "stat", id: "explicit.stat_809229260" });
    expect(id("+20 to maximum Energy Shield")).toEqual({ kind: "stat", id: "explicit.stat_3489782002" });
  });

  it("knows every modifier line of the gloves", () => {
    expect(found.unknown).toEqual([]);
    expect(found.category).toBe("armour.gloves");
  });

  it("gives the defences (as the trade site counts them) and the modifiers counted in them", () => {
    expect(gloves.defences).toEqual({ evasion: 402, energyShield: 127 });
    const ev = row("d-ev");
    expect(ev.value).toBe(402); // already 20% quality
    expect(ev.target).toEqual({ kind: "equipment", id: "ev" });
    // 37% + 88% increased Evasion and Energy Shield are one row, counted in both defences.
    const both = byLabel("37(33-38)% increased Evasion and Energy Shield");
    expect(both.value).toBe(125);
    expect(both.partOf).toEqual(["d-ev", "d-es"]);
    expect(byLabel("+72(65-78) to Evasion Rating").partOf).toEqual(["d-ev"]);
  });

  it("counts a defence at 20% quality with quality as its own multiplier, as the trade site does", () => {
    // Seen on the trade site: 422 Evasion at 12% quality with 45% increased Evasion is indexed as 452.
    const at12 = readItem(rareGloves.replace(/\r/g, "").replace("Quality: +20% (augmented)", "Quality: +12% (augmented)"))!;
    const ev = tradeRows(at12, data).rows.find((r) => r.key === "d-ev")!;
    expect(ev.value).toBe(Math.round((402 * 120) / 112));
    expect(ev.note).toBe("Q20");
  });

  it("adds up life and resistances like the trade site", () => {
    const life = row("t-pseudo.pseudo_total_life");
    expect(life.value).toBe(36);
    expect(life.label).toBe("total maximum Life");
    // Fire (24) and the socketed Lightning rune (18): one elemental total, as the trade site adds them.
    expect(row("t-pseudo.pseudo_total_elemental_resistance").value).toBe(42);
  });

  it("counts 2 Mana per Intelligence in the total Mana, like the trade site", () => {
    // Seen on the trade site: +31 Mana and +10 Intelligence make a total Mana of 51.
    const boots = tradeRows(readItem(rareBoots)!, data).rows;
    expect(boots.find((r) => r.key === "t-pseudo.pseudo_total_mana")!.value).toBe(77 + 2 * 29);
    expect(boots.find((r) => r.key === "t-pseudo.pseudo_total_life")!.value).toBe(108);
  });

  it("reads the tier's roll range", () => {
    expect(byLabel("+36(33-41) to maximum Life").range).toEqual([33, 41]);
  });
});

describe("unique with runes and a granted skill", () => {
  const found = tradeRows(readItem(uniqueBody)!, data);
  const row = (start: string) => found.rows.find((r) => r.label.startsWith(start))!;
  const ticked = (o: Partial<TradeOptions>) => {
    const picks = presetPicks(found, "similar", { ...OPTIONS, ...o });
    return found.rows.filter((r) => picks[r.key].checked).map((r) => r.label);
  };

  it("shows the runes and the skill, with their own trade ids", () => {
    expect(row("+75 to maximum Life")).toMatchObject({ group: "rune", target: { id: "rune.stat_3299347043" }, value: 75 });
    expect(row("+18% to Lightning Resistance").group).toBe("rune");
    expect(row("Grants Skill")).toMatchObject({ group: "skill", target: { id: "skill.withering_presence" }, value: 17 });
  });

  it("knows the unique's fixed lines (\"— Unscalable Value\"), searched as present", () => {
    expect(found.unknown).toEqual([]);
    expect(row("Curses you inflict can affect Hexproof Enemies")).toMatchObject({ group: "unique", target: { id: "explicit.stat_1367119630" }, flag: true });
    expect(row("Withered you inflict has infinite Duration").target.id).toBe("explicit.stat_1354656031");
    // Fixed: not ticked by "rolled", ticked by "all".
    expect(ticked({})).not.toContain("Curses you inflict have infinite Duration — Unscalable Value");
    expect(ticked({ uniqueTicks: "all" })).toContain("Curses you inflict have infinite Duration — Unscalable Value");
  });

  it("ticks the rolled lines, all of them, or none, as the options say", () => {
    // The rolled Evasion and Energy Shield, through the item's own values.
    expect(ticked({})).toEqual(["Evasion Rating", "Energy Shield", "+24(23-29)% to Chaos Resistance"]);
    expect(ticked({ uniqueTicks: "none" })).toEqual([]);
    // "All": never the runes or the skill.
    expect(ticked({ uniqueTicks: "all" }).some((l) => l.includes("(rune)") || l.startsWith("+75") || l.startsWith("Grants"))).toBe(false);
  });
});

describe("a base RePoE doesn't know yet", () => {
  it("is found in the name with the trade site's bases (Prospero's Coin)", () => {
    const found = tradeRows(readItem(magicCoin)!, data);
    expect(found.base).toBe("Prospero's Coin");
  });
});

describe("unique belt (Zerphi's Genesis)", () => {
  it("knows the unique-only stats", () => {
    expect(tradeRows(readItem(uniqueBelt)!, data).unknown).toEqual([]);
  });
});

describe("tradeQuery", () => {
  const gloves = readItem(rareGloves)!;

  it("searches any gloves, with the defences as equipment filters, Instant Buyout", () => {
    const q = (tradeSearch(gloves, data, OPTIONS).query as Query).query;
    expect(q.type).toBeUndefined();
    expect(q.status.option).toBe("securable");
    expect(q.filters.type_filters.filters.category.option).toBe("armour.gloves");
    expect(q.filters.equipment_filters.filters).toEqual({ ev: { min: 361 }, es: { min: 114 } });
    expect(q.stats[0].filters).toContainEqual({ id: "pseudo.pseudo_total_life", value: { min: 32 }, disabled: false });
  });

  it("same base: the base type instead of the category", () => {
    const found = tradeRows(gloves, data);
    const opts = { ...OPTIONS, sameBase: true, saleType: "any" as const };
    const q = (tradeQuery(found, presetPicks(found, "base", opts), opts, gloves) as Query).query;
    expect(q.type).toBe("Utility Wraps");
    expect(q.status.option).toBe("any");
    expect(q.stats[0].filters).toEqual([]);
  });

  it("gives a weapon its DPS rows", () => {
    const found = tradeRows(readItem(rareCrossbow)!, data);
    expect(found.unknown).toEqual([]);
    expect(found.rows.some((r) => r.group === "weapon" && r.target.id === "pdps")).toBe(true);
  });

  it("opens the search on the trade site for the league", () => {
    const url = tradeUrl(tradeSearch(gloves, data).query, "Conquerors of Wraeclast");
    expect(url.startsWith("https://www.pathofexile.com/trade2/search/poe2/Conquerors%20of%20Wraeclast?q=")).toBe(true);
  });
});

describe("negative values", () => {
  it("keeps the minus of a negative roll and searches it as a minimum", () => {
    const text = rareGloves.replace("+24(21-25)% to Fire Resistance", "-13(-15--10)% to Fire Resistance");
    const found = tradeRows(readItem(text)!, data);
    const row = found.rows.find((r) => r.label.startsWith("-13"))!;
    expect(row.value).toBe(-13);
    expect(row.range).toEqual([-15, -10]);
    const pick = presetPicks(found, "similar", { ...OPTIONS, minPercent: 100 })[row.key];
    expect(pick.min).toBe(-13);
    expect(pick.max).toBeUndefined();
  });
});

describe("rarity filter", () => {
  const item = readItem(uniqueBelt)!;
  const rare = { ...item, rarity: "Rare" as const, name: "" };
  const found = tradeRows(rare, modData as unknown as ModData);
  const rarityOf = (rarity?: TradeOptions["rarity"]) =>
    (tradeQuery(found, {}, { ...DEFAULT_TRADE_OPTIONS, rarity }, rare) as { query: { filters: { type_filters: { filters: { rarity: { option: string } } } } } }).query.filters
      .type_filters.filters.rarity.option;
  it("searches the rarity picked, or every rarity but unique", () => {
    expect(rarityOf("magic")).toBe("magic");
    expect(rarityOf("any")).toBe("nonunique");
    expect(rarityOf(undefined)).toBe("nonunique");
  });
  it("starts with no rarity filter, or the item's own when the options say so", () => {
    const magic = { ...rare, rarity: "Magic" as const };
    const option = (q: object) => (q as { query: { filters: { type_filters: { filters: { rarity: { option: string } } } } } }).query.filters.type_filters.filters.rarity.option;
    expect(option(tradeSearch(magic, modData as unknown as ModData).query)).toBe("nonunique");
    expect(option(tradeSearch(magic, modData as unknown as ModData, { rarityFilter: "item" }).query)).toBe("magic");
  });
});

describe("minimum item level", () => {
  const item = readItem(`Item Class: Two Hand Swords
Rarity: Normal
Greatsword
--------
Requires: Level 73, 171 Str, 62 Dex
--------
Item Level: 81
--------
25% increased Melee Strike Range with this weapon`)!;
  const query = (options: Partial<TradeOptions>) => (tradeSearch(item, data, options).query as Query).query;
  it("keeps equip requirements independent and excludes ilvl 79 by its lower bound", () => {
    const q = query({ minItemLevel: item.itemLevel });
    expect(q.filters.type_filters.filters.ilvl).toEqual({ min: 81 });
    expect(79 >= q.filters.type_filters.filters.ilvl.min).toBe(false);
    expect(q.filters.req_filters).toBeUndefined();
    expect(query({ minItemLevel: 81, maxRequiredLevel: 73 }).filters.req_filters.filters.lvl).toEqual({ max: 73 });
    expect(query({ maxRequiredLevel: 73 }).filters.type_filters.filters.ilvl).toBeUndefined();
    expect(JSON.parse(new URL(tradeUrl({ query: q }, "Standard")).searchParams.get("q")!).query).toEqual(q);
  });
  it("omits disabled and invalid minimum levels", () => {
    for (const minItemLevel of [undefined, NaN, 0, -1, 1.5, 101, Infinity]) {
      expect(query({ minItemLevel }).filters.type_filters.filters.ilvl).toBeUndefined();
    }
  });
});
