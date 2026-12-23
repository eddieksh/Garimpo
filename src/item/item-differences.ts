// The item copied next to the one worn: their numbers in a table, and what only one of them does.

import type { ModData } from "../data/game-data";
import { ELEMENTAL } from "../trade/site-totals";
import { addedElemental, allLines, lineResistances, type Resistance } from "../trade/stat-lines";
import { tradeRows } from "../trade/trade-rows";
import { ELEMENTS, elementalDps, type Element } from "./damage";
import type { CopiedItem } from "./item";

// ---- The table

export interface CompareRow {
  id: string;
  label: string;
  here: number;
  mine: number;
  diff: number;
  /** One of those the row above adds up. */
  part?: boolean;
}
const oneDecimal = (value: number) => Math.round(value * 10) / 10;
const compared = (id: string, label: string, here = 0, mine = 0): CompareRow => ({ id, label, here: oneDecimal(here), mine: oneDecimal(mine), diff: oneDecimal(here - mine) });
const asPart = (row: CompareRow): CompareRow => ({ ...row, part: true });

const DPS_OF: Record<Element, string> = { fire: "Fire DPS", cold: "Cold DPS", lightning: "Lightning DPS" };
const RESISTANCE: Record<Resistance, string> = { fire: "Fire Resistance", cold: "Cold Resistance", lightning: "Lightning Resistance", chaos: "Chaos Resistance" };

export function compareTotals(here: CopiedItem, mine: CopiedItem, data: ModData): CompareRow[] {
  // The price check's own, without its resistances: these are told one by one, below.
  const numbers = (item: CopiedItem) => tradeRows(item, data).rows.filter(({ group, target }) => ["weapon", "defence", "total"].includes(group) && !target.id.endsWith("_resistance"));
  const [ours, theirs] = [numbers(here), numbers(mine)];
  const labels = new Map([...theirs, ...ours].map(({ target, label }) => [target.id, label]));
  const order = [...new Set([...ours, ...theirs].map(({ target }) => target.id))];
  const rows = order.flatMap((id) => {
    const of = (list: typeof ours) => list.find(({ target }) => target.id === id)?.value;
    const row = compared(id, labels.get(id)!, of(ours), of(theirs));
    return id === "edps" ? [row, ...byElement(here, mine)] : [row];
  });
  return [...rows, ...resistances(here, mine)];
}

/** None where the text of one of them doesn't tell which damage is of which element. */
function byElement(here: CopiedItem, mine: CopiedItem): CompareRow[] {
  const [ours, theirs] = [here, mine].map((item) => elementalDps(item, addedElemental(item)));
  if (!ours || !theirs) return [];
  return ELEMENTS.filter((one) => ours[one] || theirs[one]).map((one) => asPart(compared(`edps-${one}`, DPS_OF[one], ours[one], theirs[one])));
}

/** The elemental ones under their total, then chaos, which isn't in it. */
function resistances(here: CopiedItem, mine: CopiedItem): CompareRow[] {
  const sums = (item: CopiedItem) => {
    const all: Partial<Record<Resistance, number>> = {};
    for (const { resistance, value } of allLines(item).flatMap(lineResistances)) all[resistance] = (all[resistance] ?? 0) + value;
    return all;
  };
  const [ours, theirs] = [sums(here), sums(mine)];
  const has = (one: Resistance) => one in ours || one in theirs;
  const row = (one: Resistance) => compared(one, RESISTANCE[one], ours[one], theirs[one]);
  const elements = ELEMENTS.filter(has);
  const total = (of: typeof ours) => elements.reduce((sum, one) => sum + (of[one] ?? 0), 0);
  return [
    ...(elements.length ? [compared("elemental", ELEMENTAL.label, total(ours), total(theirs)), ...elements.map(row).map(asPart)] : []),
    ...(has("chaos") ? [row("chaos")] : []),
  ];
}

// ---- The rest: what no number of the table has in it

export interface EffectChange {
  kind: "added" | "removed" | "changed";
  line: string;
  here: string;
  mine: string;
  diff: string;
}

const ROLL = String.raw`[+-]?\d+(?:\.\d+)?(?:\([^)]*\))?`;
/** The only lines whose numbers are an amount of something. In the others ("every 2 seconds", "Level 17
 *  Fireball") a number is part of what is said, and another number is another effect. */
const AMOUNTS = [
  new RegExp(String.raw`^Adds (?<first>${ROLL}) to (?<second>${ROLL}) .+`),
  new RegExp(String.raw`^Leech (?<first>${ROLL})(?<unit>%) of .+`),
  new RegExp(String.raw`^(?<first>${ROLL})(?<unit>%?) (?:to|increased|reduced|more|less) .+`),
];
interface Amount {
  /** The same effect, whatever the amount. */
  effect: string;
  values: number[];
  shown: string;
  unit: string;
}
function amount(line: string): Amount | undefined {
  const found = AMOUNTS.map((pattern) => pattern.exec(line)?.groups).find(Boolean);
  if (!found) return undefined;
  const { first = "", second, unit = "" } = found;
  const rolls = second ? [first, second] : [first];
  return {
    effect: rolls.reduce((text, roll) => text.replace(roll, "#"), line),
    values: rolls.map((roll) => Number(roll.replace(/\(.*/, ""))),
    shown: rolls.join(" to ") + unit,
    unit,
  };
}

export function compareEffects(here: CopiedItem, mine: CopiedItem, data: ModData): EffectChange[] {
  const [ours, theirs] = [effects(here, data), effects(mine, data)];
  // What both have goes first: "10% and 20%" next to "20% and 15%" is a 10 that is now 15.
  const changed = ours.filter((line) => !take(theirs, (other) => here.itemClass === mine.itemClass && other === line));
  const changes = changed.map((line): EffectChange => {
    const now = amount(line);
    // On another class of item the same words may be of the item's own numbers.
    const other = now && here.itemClass === mine.itemClass ? take(theirs, (other) => amount(other)?.effect === now.effect) : undefined;
    const before = other && amount(other);
    if (!now || !before) return { kind: "added", line, here: now?.shown ?? "Present", mine: "—", diff: "+ Added" };
    const diff = now.values.map((value, place) => signed(value - before.values[place]!)).join(" to ") + now.unit;
    return { kind: "changed", line, here: now.shown, mine: before.shown, diff };
  });
  return [...changes, ...theirs.map((line): EffectChange => ({ kind: "removed", line, here: "—", mine: amount(line)?.shown ?? "Present", diff: "− Removed" }))];
}
const signed = (value: number) => (value > 0 ? "+" : "") + Math.round(value * 1000) / 1000;
/** Out of the list: each is compared once. */
function take(list: string[], is: (line: string) => boolean): string | undefined {
  const place = list.findIndex(is);
  return place < 0 ? undefined : list.splice(place, 1)[0];
}

function effects(item: CopiedItem, data: ModData): string[] {
  const counted = new Set(tradeRows(item, data).rows.flatMap(({ partOf, sourceKeys }) => (partOf ? sourceKeys! : [])));
  const left = (name: string, lines: string[] = []) => lines.filter((line, place) => !counted.has(`${name}${place}`) && !lineResistances(line).length);
  return [
    ...item.mods.flatMap(({ lines }, place) => sentences(left(`m${place}l`, lines))),
    ...left("rune", item.runes),
    ...left("enchant", item.enchants),
    ...left("alloc", item.allocations),
    ...left("skill", item.grantedSkills),
  ];
}
/** A line that stops at such a word goes on in the next. */
const GOES_ON = /\b(?:on|to|of|with|as|and|or|the|an?)\s*$/i;
function sentences(lines: string[]): string[] {
  return lines.reduce<string[]>((all, line) => {
    const last = all[all.length - 1];
    return last !== undefined && GOES_ON.test(last) && !amount(line) ? [...all.slice(0, -1), `${last}\n${line}`] : [...all, line];
  }, []);
}

/** Gained or lost is all it says: which is better is the player's to tell. */
export function groupEffects(changes: EffectChange[]) {
  const groups = [["Gains", "added"], ["Losses", "removed"], ["Changes", "changed"]] as const;
  return groups.map(([title, kind]) => ({ title, kind, rows: changes.filter((change) => change.kind === kind) })).filter(({ rows }) => rows.length);
}
