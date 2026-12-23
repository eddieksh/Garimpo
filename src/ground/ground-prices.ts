/**
 * Prices of the items lying on the ground, from one screen read: each label recognised gets the
 * icon of a currency and an approximate value beside it (views/LabelsView.vue).
 */
import { mainColumn, matchNames, nameShape, similarity, type ScreenLine } from "./screen-read";
import { FEW_LISTINGS, type Unique, type UniqueSnapshot } from "../market/unique-prices";

/** Values of one orb of each, in the league's primary currency. */
type Units = Partial<Record<"exalted" | "divine" | "chaos", number>>;
export interface Price {
  currency: "divine" | "exalted" | "chaos";
  amount: string;
}
export interface GroundPrice {
  name: string;
  /** For the whole stack, in the league's primary currency. */
  value: number;
  count: number;
  /** Unidentified: the dearest unique this base can be. */
  upTo: boolean;
  /** The base of a unique known for sure: it can be searched on the trade site. */
  base?: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Two decimals, without the zeros that say nothing. */
const exact = (v: number) => (v < 0.01 ? "<0.01" : String(Number(v.toFixed(2))));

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
export function isRewardList(lines: { x: number; y: number; width: number; height: number }[], unpriced: number): boolean {
  const column = mainColumn(lines).length;
  return column >= 3 ? column * 3 >= lines.length * 2 : unpriced > 0;
}

const compact = (s: string) => nameShape(s).replace(/ /g, "");
/** The line is that name and nothing else, but for a stack size: not a chat line or a tooltip that mentions it. */
export const isWhole = (text: string, name: string) => similarity(compact(text.replace(/^\s*[\dlI.,]+\s*[x×]\s+|\s+[x×]\s*\d+\s*$/i, "")), compact(name)) >= 0.85;

export function groundPrices(lines: ScreenLine[], values: Record<string, number>, snapshot: UniqueSnapshot | null, units: Units): GroundPrice[] {
  const labels = splitLabels(lines);
  const items = units.exalted ? (snapshot?.items ?? []) : [];
  const whole = (names: string[], among = labels) => matchNames(among, names).filter((m) => isWhole(m.text, m.name));
  const box = (m: { x: number; y: number; width: number; height: number }) => ({ x: m.x, y: m.y, width: m.width, height: m.height });
  const price = (u: Unique) => u.exalted * units.exalted!;

  const found: GroundPrice[] = whole(Object.keys(values)).map((m) => ({ ...box(m), name: m.name, value: values[m.name] * m.count, count: m.count, upTo: false }));

  // Uniques: by name once identified, else by base, for the labels in the uniques' colour only.
  const free = labels.filter((l) => !found.some((f) => f.x === l.x && f.y === l.y));
  const bases = whole([...new Set(items.map((u) => u.base))], free.filter((l) => l.unique));
  const used = new Set<object>();
  for (const m of whole([...new Set(items.map((u) => u.name))], free)) {
    // The base is written just under the name.
    const under = bases.find((b) => b.y > m.y && b.y - m.y < m.height * 2 && b.x < m.x + m.width && m.x < b.x + b.width);
    if (under) used.add(under);
    const same = items.filter((u) => u.name === m.name).sort((a, b) => b.listings - a.listings);
    const unique = same.find((u) => u.base === under?.name) ?? same[0];
    found.push({ ...box(m), name: m.name, value: price(unique), count: 1, upTo: false, base: unique.base });
  }
  for (const m of bases) {
    if (used.has(m)) continue;
    const all = items.filter((u) => u.base === m.name);
    // An odd price asked for one of two copies on sale isn't a value.
    const solid = all.filter((u) => u.listings >= FEW_LISTINGS);
    const [best] = (solid.length ? solid : all).sort((a, b) => b.exalted - a.exalted);
    found.push({ ...box(m), name: best.name, value: price(best), count: 1, upTo: all.length > 1, ...(all.length === 1 && { base: best.base }) });
  }
  return found.sort((a, b) => a.y - b.y || a.x - b.x);
}
