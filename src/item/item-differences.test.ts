import { describe, expect, it } from "vitest";
import { modData } from "../data/mod-data";
import { tradeRows } from "../trade/trade-rows";
import { readItem, type CopiedItem } from "./item";
import { compareEffects, compareTotals, groupEffects } from "./item-differences";

const BLANK = readItem("Item Class: Gloves\nRarity: Rare\nTest\nLinen Gloves\n--------\nItem Level: 66")!;
/** Gloves whose one modifier has these lines. */
const gloves = (lines: string[] = [], more: Partial<CopiedItem> = {}): CopiedItem => ({ ...BLANK, mods: [{ kind: "prefix", tags: [], lines }], ...more });
const NOTHING = gloves();
const told = (here: CopiedItem, mine: CopiedItem = NOTHING) => compareEffects(here, mine, modData);
/** "added …", "changed …: +8%". */
const short = (...items: Parameters<typeof told>) => told(...items).map(({ kind, line, diff }) => (kind === "changed" ? `${kind} ${line}: ${diff}` : `${kind} ${line}`));

describe("the effects no number of the table has", () => {
  it("are gained or lost", () => {
    expect(told(gloves(["Cannot be Frozen"]), gloves(["Cannot be Stunned"]))).toEqual([
      { kind: "added", line: "Cannot be Frozen", here: "Present", mine: "—", diff: "+ Added" },
      { kind: "removed", line: "Cannot be Stunned", here: "—", mine: "Present", diff: "− Removed" },
    ]);
  });
  it("have a difference where both have an amount of the same thing", () => {
    const pairs: [string, string, string][] = [
      ["18% increased Damage while moving", "10% increased Damage while moving", "+8%"],
      ["Leech 9.2(9-9.9)% of Physical Attack Damage as Life", "Leech 6(5-7)% of Physical Attack Damage as Life", "+3.2%"],
      ["Adds 13(10-15) to 25(18-26) Physical Damage to Attacks", "Adds 15(12-17) to 20(18-22) Physical Damage to Attacks", "-2 to +5"],
    ];
    for (const [here, mine, diff] of pairs) expect(short(gloves([here]), gloves([mine]))).toEqual([`changed ${here}: ${diff}`]);
    // With what each could have been.
    expect(told(gloves([pairs[1]![0]]), gloves([pairs[1]![1]]))[0]).toMatchObject({ here: "9.2(9-9.9)%", mine: "6(5-7)%" });
  });
  it("have none where it isn't the same thing", () => {
    const pairs = [
      ["10% increased Damage while moving", "10% increased Damage while stationary"],
      ["10% increased Damage", "10% reduced Damage"],
      ["10% increased Damage for 2 seconds", "20% increased Damage for 3 seconds"],
      ["Adds 1 to 5 Physical Damage to Attacks", "Adds 1 to 5 Physical Damage to Spells"],
      ["Leech 5% of Physical Attack Damage as Life", "Leech 5% of Physical Attack Damage as Mana"],
      // Here the numbers are part of what is said.
      ["Trigger a Skill every 2 seconds", "Trigger a Skill every 3 seconds"],
    ];
    for (const [here, mine] of pairs) expect(short(gloves([here!]), gloves([mine!]))).toEqual([`added ${here}`, `removed ${mine}`]);
    // The same words on a weapon may be of the weapon alone.
    const speed = "10% increased Attack Speed";
    expect(short(gloves([speed]), gloves([speed], { itemClass: "One Hand Swords" }))).toEqual([`added ${speed}`, `removed ${speed}`]);
  });
  it("aren't told where both have them, each time they do", () => {
    const [ten, fifteen, twenty] = [10, 15, 20].map((value) => `${value}% increased Damage`) as [string, string, string];
    expect(short(gloves([ten, twenty]), gloves([twenty, fifteen]))).toEqual([`changed ${ten}: -5%`]);
    expect(short(gloves(["Cannot be Frozen", "Cannot be Frozen"]), gloves(["Cannot be Frozen"]))).toEqual(["added Cannot be Frozen"]);
  });
  it("aren't told twice when a total has them, whatever they come from", () => {
    expect(short(gloves(["+23 to maximum Life", "+10 to maximum Life", "+27 to Dexterity"]))).toEqual([]);
    const LIFE = { runes: ["+10 to maximum Life"] }, DAMAGE = "18% increased Damage", SKILL = "Grants Skill: Level 17 Fireball";
    expect(short(gloves([], LIFE))).toEqual([]);
    expect(short(gloves([DAMAGE], LIFE))).toEqual([`added ${DAMAGE}`]);
    expect(short(gloves(["+20 to maximum Life"], { runes: ["+10% to Fire Resistance", "12% increased Attack Speed"] }))).toEqual(["added 12% increased Attack Speed"]);
    expect(short(gloves(["+20 to maximum Life"], { ...LIFE, grantedSkills: [SKILL] }))).toEqual([`added ${SKILL}`]);
  });
  it("of two lines stay together", () => {
    const lines = ["Ambushing Hits with this Weapon inflict Corrupted Blood on", "Hit equal to 27(21-37)% of Damage dealt"];
    expect([short(gloves(lines)), short(NOTHING, gloves(lines)), short(gloves(lines), gloves(lines))]).toEqual([[`added ${lines.join("\n")}`], [`removed ${lines.join("\n")}`], []]);
  });
  it("include the passives an amulet allocates, by itself or instilled", () => {
    const amulet = (line: string) => readItem(`Item Class: Amulets\nRarity: Rare\nTest Charm\nGold Amulet\n--------\nItem Level: 75\n--------\n${line}`)!;
    for (const how of ["", " (enchant)"]) expect(short(amulet(`Allocates Succour${how}`), amulet(`Allocates Other${how}`))).toEqual(["added Allocates Succour", "removed Allocates Other"]);
    expect(short(amulet("Allocates Succour (enchant)"), amulet("Allocates Succour (enchant)"))).toEqual([]);
  });
  it("are put together by what became of them", () => {
    const groups = groupEffects(told(gloves(["Cannot be Frozen", "20% reduced Damage"]), gloves(["Cannot be Stunned", "10% reduced Damage"])));
    expect(groups.map(({ title, rows }) => [title, rows.map(({ line }) => line)])).toEqual([["Gains", ["Cannot be Frozen"]], ["Losses", ["Cannot be Stunned"]], ["Changes", ["20% reduced Damage"]]]);
    expect(groupEffects([])).toEqual([]);
  });
});

describe("the table", () => {
  /** "total: here / mine / difference", those of a part under a dash. */
  const table = (here: CopiedItem, mine: CopiedItem, which = /./) =>
    compareTotals(here, mine, modData).filter(({ id }) => which.test(id)).map(({ part, label, here, mine, diff }) => `${part ? "- " : ""}${label}: ${here} / ${mine} / ${diff}`);
  /** The parts make the row above them. */
  function addsUp(here: CopiedItem, mine: CopiedItem, whole: string, parts: RegExp) {
    const rows = compareTotals(here, mine, modData);
    for (const side of ["here", "mine", "diff"] as const)
      expect(rows.filter(({ id, part }) => part && parts.test(id)).reduce((all, row) => all + row[side], 0)).toBeCloseTo(rows.find(({ id }) => id === whole)![side], 0);
  }

  describe("of resistances", () => {
    const many = gloves(["+20(16-20)% to Fire Resistance", "+10% to all Elemental Resistances", "+8% to Cold and Lightning Resistances"], { runes: ["+12% to Fire Resistance"], enchants: ["+5% to Cold Resistance"] });
    it("adds those of every source, in all and by element", () => {
      const cold = gloves(["+30% to Cold Resistance"]);
      expect(table(many, cold)).toEqual(["total Elemental Resistance: 83 / 30 / 53", "- Fire Resistance: 42 / 0 / 42", "- Cold Resistance: 23 / 30 / -7", "- Lightning Resistance: 18 / 0 / 18"]);
      addsUp(many, cold, "elemental", /fire|cold|lightning/);
      expect([told(many, cold), told(cold, many)]).toEqual([[], []]);
    });
    it("says what the price check says", () => {
      const many = gloves(["+20% to Fire Resistance", "+10% to all Elemental Resistances"], { runes: ["+12% to Cold Resistance"] });
      const asked = tradeRows(many, modData).rows.find(({ target }) => target.id === "pseudo.pseudo_total_elemental_resistance");
      expect(compareTotals(many, NOTHING, modData)[0]).toMatchObject({ id: "elemental", here: asked!.value });
    });
    it("has chaos by itself, and only what one of them has", () => {
      const chaos = gloves(["+9% to Chaos Resistance"]);
      expect(table(gloves(["+15% to Fire and Chaos Resistances"]), chaos)).toEqual(["total Elemental Resistance: 15 / 0 / 15", "- Fire Resistance: 15 / 0 / 15", "Chaos Resistance: 15 / 9 / 6"]);
      expect(table(NOTHING, chaos)).toEqual(["Chaos Resistance: 0 / 9 / -9"]);
    });
    it("leaves the maximum ones, and those of minions, to the effects", () => {
      const other = gloves(["+1% to Maximum Fire Resistance", "Minions have +10% to all Elemental Resistances"]);
      expect([table(other, NOTHING), told(other).length]).toEqual([[], 2]);
    });
  });

  describe("of a weapon's damage", () => {
    /** 1.5 attacks per second. */
    function bow(damage: string[], mods: string[] = [], runes: string[] = []): CopiedItem {
      const parts = [
        "Item Class: Crossbows\nRarity: Rare\nTest Core\nDesolate Crossbow", ["Physical Damage: 28-113", ...damage, "Attacks per Second: 1.50"].join("\n"), "Item Level: 77",
        ...(runes.length ? [runes.map((rune) => `${rune} (rune)`).join("\n")] : []), ["+10 to Strength", ...mods].map((mod) => `{ Prefix Modifier "Test" (Tier: 5) }\n${mod}`).join("\n"),
      ];
      return readItem(parts.join("\n--------\n"))!;
    }
    const PLAIN = bow([]);
    const FIRE = bow(["Fire Damage: 10-20 (augmented)"], ["Adds 10(8-12) to 20(18-22) Fire Damage"]);
    const elements = (here: CopiedItem, mine: CopiedItem) => table(here, mine, /^edps/);
    it("tells the elements, by the lines that add them", () => {
      expect(elements(FIRE, PLAIN)).toEqual(["Elemental DPS: 22.5 / 0 / 22.5", "- Fire DPS: 22.5 / 0 / 22.5"]);
      const both = bow(["Elemental Damage: 15-25 (augmented), 2-38 (augmented)"], ["Adds 2(1-3) to 38(28-40) Lightning Damage", "Adds 10 to 18 Fire Damage"], ["Adds 5 to 7 Fire Damage"]);
      expect(elements(both, PLAIN)).toEqual(["Elemental DPS: 60 / 0 / 60", "- Fire DPS: 30 / 0 / 30", "- Lightning DPS: 30 / 0 / 30"]);
      const other = bow(["Elemental Damage: 4-8 (augmented), 1-9 (augmented)"], ["Adds 4 to 8 Cold Damage", "Adds 1 to 9 Lightning Damage"]);
      expect(elements(FIRE, other)).toEqual(["Elemental DPS: 22.5 / 16.5 / 6", "- Fire DPS: 22.5 / 0 / 22.5", "- Cold DPS: 0 / 9 / -9", "- Lightning DPS: 0 / 7.5 / -7.5"]);
      addsUp(FIRE, other, "edps", /^edps-/);
    });
    it("doesn't guess them", () => {
      const unclear = [bow(["Elemental Damage: 10-20, 2-38"]), bow(["Elemental Damage: 10-20, 2-38"], ["Adds 10 to 20 Fire Damage", "Adds 10 to 20 Cold Damage", "Adds 2 to 38 Lightning Damage"])];
      for (const one of unclear) expect(elements(one, FIRE)).toEqual(["Elemental DPS: 52.5 / 22.5 / 30"]);
      expect(elements(PLAIN, PLAIN)).toEqual([]);
    });
    it("has chaos in the whole only, and its line among the effects", () => {
      const chaos = bow(["Chaos Damage: 10-20 (augmented)"], ["Adds 10 to 20 Chaos Damage"]);
      expect(compareTotals(chaos, PLAIN, modData).find(({ id }) => id === "dps")!.diff).toBe(22.5);
      expect([elements(chaos, PLAIN), short(chaos, PLAIN)]).toEqual([[], ["added Adds 10 to 20 Chaos Damage"]]);
    });
  });
});
