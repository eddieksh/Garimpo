/**
 * Prices of the items lying on the ground, from one screen read: each label recognised gets the
 * icon of a currency and an approximate value beside it (LabelsView.vue).
 */
import { writeNumber } from "../i18n/i18n";
import { letters, likeness } from "./likeness";
import { boxOf, column, inReadingOrder, samePlace, type Box, type ScreenLine } from "./lines";
import { matchNames } from "./name-match";
import { FEW_LISTINGS, type Unique, type UniqueSnapshot } from "../market/unique-prices";

/** Values of one orb of each, in the league's primary currency. */
type Units = Partial<Record<"exalted" | "divine" | "chaos", number>>;
export interface Price {
  currency: "divine" | "exalted" | "chaos";
  amount: string;
}
export interface GroundPrice extends Box {
  name: string;
  /** For the whole stack, in the league's primary currency. */
  value: number;
  count: number;
  /** Which unique it is can't be told: `name` is its base, and `value` what the dearest it can be is worth, which isn't its price. */
  unidentified: boolean;
  /** A unique's: it can be searched on the trade site. */
  base?: string;
}

/** Two decimals, without the zeros that say nothing. */
const exact = (v: number) => (v < 0.01 ? `<${writeNumber(0.01)}` : writeNumber(Number(v.toFixed(2))));

/** The value in Exalted and in Chaos Orbs; in Divine Orbs from two of them up. Empty without a price or a rate. */
export function exactPrices(value: number, units: Units): Price[] {
  if (!Number.isFinite(value) || value <= 0) return [];
  const { divine } = units;
  const among = divine && value >= 2 * divine ? (["divine"] as const) : (["exalted", "chaos"] as const);
  return among.flatMap((currency) => (units[currency] ? [{ currency, amount: exact(value / units[currency]!) }] : []));
}

/** Labels side by side, read as one line by the OCR: apart again, where the gap is wider than a space. */
export function splitLabels(lines: ScreenLine[]): ScreenLine[] {
  return lines.flatMap((line) => {
    const words = line.words ?? [];
    if (words.length < 2) return [line];
    const groups = [[words[0]]];
    for (const word of words.slice(1)) {
      const group = groups[groups.length - 1];
      const last = group[group.length - 1];
      if (word.x - (last.x + last.width) > line.height * 0.9) groups.push([word]);
      else group.push(word);
    }
    if (groups.length < 2) return [line];
    return groups.map((g) => {
      const last = g[g.length - 1];
      return { ...line, text: g.map((w) => w.text).join(" "), x: g[0].x, width: last.x + last.width - g[0].x, words: g };
    });
  });
}

/** The lines form a list (the Runeshape tome, a stash…), not items scattered on the ground. */
export function isRewardList(lines: Box[], unpriced: number): boolean {
  const listed = column(lines).length;
  return listed >= 3 ? listed * 3 >= lines.length * 2 : unpriced > 0;
}

/** The line is that name and nothing else, but for a stack size: not a chat line or a tooltip that mentions it. */
export const isWhole = (text: string, name: string) => likeness(letters(text.replace(/^\s*[\dlI.,]+\s*[x×]\s+|\s+[x×]\s*\d+\s*$/i, "")), letters(name)) >= 0.85;

export function groundPrices(lines: ScreenLine[], values: Record<string, number>, snapshot: UniqueSnapshot | null, units: Units): GroundPrice[] {
  const labels = splitLabels(lines);
  const items = units.exalted ? (snapshot?.items ?? []) : [];
  const whole = (names: string[], among = labels) => matchNames(among, names).filter((m) => isWhole(m.text, m.name));
  const price = (u: Unique) => u.exalted * units.exalted!;

  const found: GroundPrice[] = whole(Object.keys(values)).map((m) => ({ ...boxOf(m), name: m.name, value: values[m.name] * m.count, count: m.count, unidentified: false }));

  // Uniques: by name once identified, else by base, for the labels in the uniques' colour only.
  const free = labels.filter((l) => !found.some((f) => samePlace(f, l)));
  const bases = whole([...new Set(items.map((u) => u.base))], free.filter((l) => l.unique));
  const used = new Set<object>();
  for (const m of whole([...new Set(items.map((u) => u.name))], free)) {
    // The base is written just under the name.
    const under = bases.find((b) => b.y > m.y && b.y - m.y < m.height * 2 && b.x < m.x + m.width && m.x < b.x + b.width);
    if (under) used.add(under);
    const same = items.filter((u) => u.name === m.name).sort((a, b) => b.listings - a.listings);
    const unique = same.find((u) => u.base === under?.name) ?? same[0];
    found.push({ ...boxOf(m), name: m.name, value: price(unique), count: 1, unidentified: false, base: unique.base });
  }
  for (const m of bases) {
    if (used.has(m)) continue;
    const all = items.filter((u) => u.base === m.name);
    // An odd price asked for one of two copies on sale isn't a value.
    const solid = all.filter((u) => u.listings >= FEW_LISTINGS);
    const [best] = (solid.length ? solid : all).sort((a, b) => b.exalted - a.exalted);
    found.push({ ...boxOf(m), name: m.name, value: price(best), count: 1, unidentified: true, base: m.name });
  }
  return inReadingOrder(found);
}
