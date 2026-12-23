// The item as a list of what can be asked for in a search: its modifiers, and what they make together (a
// weapon's damage, an armour's defences, the totals the trade site adds up).

import type { ModData } from "../data/game-data";
import { weaponDps } from "../item/damage";
import type { CopiedItem, Defences } from "../item/item";
import { findBaseName, isRelic } from "../item/pools";
import { classLabel } from "../item/stat-text";
import { ELEMENTAL, isElemental, sharesOf, type SiteTotal } from "./site-totals";
import { lineStat, lineValue, relicStat, siteStat, type StatSource } from "./stat-lines";

export type RowGroup = "weapon" | "defence" | "total" | "implicit" | "prefix" | "suffix" | "unique" | "skill" | "rune";

export interface TradeRow {
  /** Where it is on the item ("m2l0": the first line of its third modifier), or which number it is ("d-ev"). */
  key: string;
  /** Of all the lines in it: a stat two modifiers have is one row. */
  sourceKeys?: string[];
  group: RowGroup;
  label: string;
  /** A stat, or one of the site's fields for an item's own numbers. */
  target: { kind: "stat"; id: string; alts?: string[] } | { kind: "equipment"; id: string };
  value: number;
  /** Written with a minus: "-13% to Cold Resistance". */
  negative?: boolean;
  /** It has no number: there or not. */
  flag?: boolean;
  /** What its tier can be. */
  range?: [low: number, high: number];
  tier?: number;
  /** The keys of what is in it, and of what it is in. */
  parts?: string[];
  partOf?: string[];
  /** "Q20": `value` is with 20% quality, `now` as it is. */
  note?: string;
  now?: number;
  /** Next to nobody pays for it. */
  minor?: boolean;
}

export interface TradeRows {
  rows: TradeRow[];
  /** Lines that are no stat of the site. */
  unknown: string[];
  base: string;
  /** `base` is a base, and not a Magic item's whole name. */
  resolved: boolean;
  /** The kind of item, for the site. */
  category?: string;
  /** With neither there is nothing to search by. */
  searchable: boolean;
  unique: boolean;
}

/** Said in the place of the prices. */
export const UNKNOWN_BASE = "Garimpo doesn't know this item's base type, so no search was sent.";

/** The site's kinds, by the classes of the game's data. */
const CATEGORIES: Record<string, string> = Object.fromEntries(
  Object.entries<Record<string, string>>({
    weapon: {
      onesword: "One Hand Sword", twosword: "Two Hand Sword", oneaxe: "One Hand Axe", twoaxe: "Two Hand Axe", onemace: "One Hand Mace", twomace: "Two Hand Mace",
      spear: "Spear", claw: "Claw", dagger: "Dagger", flail: "Flail", warstaff: "Warstaff", staff: "Staff", wand: "Wand", sceptre: "Sceptre",
      bow: "Bow", crossbow: "Crossbow", trap: "TrapTool", talisman: "Talisman",
    },
    armour: { helmet: "Helmet", chest: "Body Armour", gloves: "Gloves", boots: "Boots", shield: "TowerShield,Targe,CrestShield", buckler: "Buckler", focus: "Focus", quiver: "Quiver" },
    accessory: { amulet: "Amulet", ring: "Ring", belt: "Belt" },
    flask: { life: "LifeFlask", mana: "ManaFlask", charm: "UtilityFlask" },
    map: { waystone: "Map", tablet: "TowerAugmentation" },
    sanctum: { relic: "Relic" },
  }).flatMap(([kind, of]) => Object.entries(of).flatMap(([name, classes]) => classes.split(",").map((itemClass) => [itemClass, `${kind}.${name}`]))),
);
CATEGORIES.Jewel = "jewel";
/** By the class as the game copies it. */
const BY_LABEL = new Map(Object.entries(CATEGORIES).map(([itemClass, category]) => [classLabel(itemClass), category]));

const DEFENCES: { of: keyof Defences; id: string; label: string; word: RegExp }[] = [
  { of: "armour", id: "ar", label: "Armour", word: /\barmour\b/ },
  { of: "evasion", id: "ev", label: "Evasion Rating", word: /\bevasion\b/ },
  { of: "energyShield", id: "es", label: "Energy Shield", word: /\benergy shield\b/ },
];
const MINOR = /light radius|attribute requirements|\b(?:life|mana) gained|per enemy killed|\bon kill\b/;
const twoDecimals = (value: number) => Math.round(value * 100) / 100;

/** Nothing is ticked yet: see trade-query.ts. */
export function tradeRows(item: CopiedItem, data: ModData): TradeRows {
  return new Reading(item, data).result();
}

interface Line { key: string; text: string; group: RowGroup; from: StatSource; tier?: number }
/** A row of a line, with the stat it is. */
type StatRow = TradeRow & { stat: string; opposite: boolean };

class Reading {
  private readonly base: string;
  private readonly resolved: boolean;
  private readonly relic: boolean;
  private readonly tags: string[];
  private readonly unknown: string[] = [];
  private readonly stats: StatRow[] = [];

  constructor(private readonly item: CopiedItem, private readonly data: ModData) {
    // A Magic item's line has more than its base. In any other it is the base, though the data may not know it.
    const written = item.rarity === "Magic" ? "" : item.baseType.replace(/^Superior /, "");
    const known = findBaseName(item, data) ?? longestIn(item.baseType, data.tradeBases ?? []);
    this.resolved = !!(known || written);
    this.base = known ?? (written || item.baseType);
    this.tags = data.bases[this.base]?.tags ?? [];
    this.relic = isRelic(item, data);
    for (const line of this.lines()) this.read(line);
  }

  result(): TradeRows {
    const { item, data, base, resolved, unknown } = this;
    const itemClass = data.bases[base]?.itemClass;
    const category = itemClass === undefined ? BY_LABEL.get(item.itemClass) : CATEGORIES[itemClass];
    const made = [...this.weapon(), ...this.defences(), ...(this.relic ? [] : this.totals())];
    const own = this.stats.map(({ stat: _, opposite, ...row }): TradeRow => {
      const partOf = made.filter(({ parts }) => parts!.includes(row.key)).map(({ key }) => key);
      return { ...row, ...(row.value < 0 && !opposite && { negative: true }), ...(partOf.length && { partOf }) };
    });
    return { rows: [...made, ...own], unknown, base, resolved, category, searchable: resolved || !!category || !!item.gem, unique: item.rarity === "Unique" };
  }

  private is(tag: string) {
    return this.tags.includes(tag);
  }

  // ---- The item's own lines

  private lines(): Line[] {
    const { item, data } = this;
    const list = (name: string, group: RowGroup, from: StatSource, lines: string[] = []) => lines.map((text, place): Line => ({ key: `${name}${place}`, text, group, from }));
    const mods = item.mods.flatMap(({ kind, lines, tier }, place) => {
      if (kind !== "prefix" && kind !== "suffix" && kind !== "implicit" && kind !== "unique") return [];
      // Some stats are written on two lines.
      const whole = lines.join(" ");
      return (lines.length > 1 && data.trade?.[lineStat(whole)] ? [whole] : lines).map((text, line): Line => ({
        key: `m${place}l${line}`, text, group: kind, tier,
        from: kind === "implicit" && !lineStat(text).startsWith("allocates ") ? "implicit" : "explicit",
      }));
    });
    return [
      ...mods,
      ...list("alloc", "skill", "explicit", item.allocations),
      ...list("skill", "skill", "explicit", item.grantedSkills),
      ...list("rune", "rune", "rune", item.runes),
    ];
  }

  private read({ key, text, group, from, tier }: Line) {
    const stat = lineStat(text);
    const found = this.relic ? relicStat(stat, this.data) : siteStat(stat, from, this.isLocal(stat), this.data);
    if (!found) return void this.unknown.push(text);
    const { id, alts, opposite } = found;
    const { value: written, range } = lineValue(text);
    const value = opposite && written ? -written : (written ?? 0);
    const same = group === "skill" || group === "rune" ? undefined : this.stats.find((row) => row.group === group && row.target.id === id);
    if (same && written !== undefined) {
      same.sourceKeys!.push(key);
      same.label += ` + ${text}`;
      same.value = twoDecimals(same.value + value);
      same.range = same.range && range && [same.range[0] + range[0], same.range[1] + range[1]];
      same.tier = same.tier && tier ? Math.min(same.tier, tier) : (same.tier ?? tier);
    } else {
      this.stats.push({
        key, sourceKeys: [key], group, label: text, target: { kind: "stat", id, ...(alts && { alts }) }, value, range, tier, stat, opposite,
        ...(written === undefined && { flag: true }),
        ...(MINOR.test(stat) && { minor: true }),
      });
    }
  }

  /** It changes this item's own numbers, by the site's own list (December 2026): the attack speed of a
   *  weapon does, that of gloves doesn't. */
  private isLocal(stat: string) {
    return (this.is("weapon") && /\b(?:accuracy rating|attack speed|culling strike)\b/.test(stat))
      || (this.is("armour") && /\b(?:armour|evasion rating|energy shield)\b/.test(stat))
      || (this.is("shield") && /\bblock chance\b/.test(stat));
  }

  // ---- What they make together

  private weapon(): TradeRow[] {
    const dps = this.is("weapon") ? weaponDps(this.item) : undefined;
    if (!dps) return [];
    const by = (...stats: string[]) => this.stats.filter(({ group, stat }) => group !== "implicit" && stats.includes(stat)).map(({ key }) => key);
    const speed = by("#% increased attack speed");
    const physical = [...by("#% increased physical damage", "adds # to # physical damage"), ...speed];
    const elemental = [...by("adds # to # fire damage", "adds # to # cold damage", "adds # to # lightning damage"), ...speed];
    const best = dps.physicalAtQ20;
    const gain = best === undefined ? 0 : best - dps.physical;
    const row = (id: string, label: string, now: number, more: number, parts: string[]): TradeRow[] => {
      const value = twoDecimals(now + more);
      if (value <= 0) return [];
      const quality = best !== undefined && id !== "edps" && { note: "Q20", now: twoDecimals(now) };
      return [{ key: `w-${id}`, group: "weapon", label, target: { kind: "equipment", id }, value, parts, ...quality }];
    };
    return [
      ...row("pdps", "Physical DPS", dps.physical, gain, physical),
      ...row("edps", "Elemental DPS", dps.elemental, 0, elemental),
      ...row("dps", "Total DPS", dps.total, gain, [...new Set([...physical, ...elemental])]),
    ];
  }

  /** The site has them with 20% quality, where the item can still get there. Quality multiplies by itself: it
   *  isn't added to "increased Armour" (compared with the site's own numbers, December 2026). */
  private defences(): TradeRow[] {
    const { defences, quality = 0, corrupted, mirrored, sanctified } = this.item;
    if (!this.is("armour") || !defences) return [];
    const improves = quality < 20 && !corrupted && !mirrored && !sanctified;
    return DEFENCES.flatMap(({ of, id, label, word }): TradeRow[] => {
      const now = defences[of];
      if (!now) return [];
      const parts = this.stats.filter(({ group, stat }) => group !== "implicit" && word.test(stat) && !stat.startsWith("#% to")).map(({ key }) => key);
      const row: TradeRow = { key: `d-${id}`, group: "defence", label, target: { kind: "equipment", id }, value: Math.round(now), parts };
      return [improves ? { ...row, value: Math.round((now * 120) / (100 + quality)), note: "Q20", now: Math.round(now) } : row];
    });
  }

  private totals(): TradeRow[] {
    const totals = new Map<string, { total: SiteTotal; value: number; parts: string[]; direct: boolean }>();
    const add = (total: SiteTotal, value: number, part: string, direct: boolean) => {
      const sum = totals.get(total.id) ?? { total, value: 0, parts: [], direct: false };
      totals.set(total.id, { total, value: sum.value + value, parts: [...new Set([...sum.parts, part])], direct: sum.direct || direct });
    };
    const elemental: Parameters<typeof add>[] = [];
    for (const { key, stat, value } of this.stats) {
      const own = this.is("armour") && !stat.startsWith("#% to") && DEFENCES.some(({ word }) => word.test(stat));
      for (const { total, times, indirect } of sharesOf(stat, own)) {
        // Who buys looks for resistance, whichever: one element alone would look dearer than it is.
        if (isElemental(total)) elemental.push([ELEMENTAL, value, key, true]);
        else add(total, value * times, key, !indirect);
      }
    }
    for (const one of elemental) add(...one);
    // Life of its Strength alone isn't an item with Life.
    return [...totals.values()].filter(({ direct }) => direct).map(({ total: { id, label }, value, parts }) => (
      { key: `t-${id}`, group: "total", label, target: { kind: "stat", id }, value: twoDecimals(value), parts }
    ));
  }
}

const longestIn = (text: string, names: string[]) => names.filter((name) => text.includes(name)).sort((a, b) => b.length - a.length)[0];
