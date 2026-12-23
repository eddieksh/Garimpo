/**
 * Which modifiers were read on the screen, and in which tier. For what can't be copied, as the
 * choices of the Well of Souls.
 */
import type { ModFamily, ModTier } from "../item/pools";
import { likeness, repaired } from "./likeness";
import { inReadingOrder, rightOf, type Box, type ScreenLine } from "./lines";

export interface ModifierMatch extends Box {
  /** As read; a modifier of two lines has both. */
  text: string;
  family: ModFamily;
  /** Unknown when no tier has the values read: one was misread. */
  tier?: ModTier;
  /** 1: the best tier. */
  rank?: number;
  /** How high in its tier the first value is: 0 to 1. */
  roll?: number;
}

/** A modifier without its values, and the values: from the lowest to the highest, or twice the same. */
export interface Wording { text: string; values: [number, number][] }

const N = String.raw`\d+(?:[.,]\d+)?`;
/** "12(10-15)": a value, and what it could be; "(10-15)"; "10-15": two values; "12". */
const VALUES = new RegExp(String.raw`([+-]?${N})\s*\(\s*-?${N}\s*[-–]\s*-?${N}\s*\)|[+-]?\(\s*(-?${N})\s*[-–]\s*(-?${N})\s*\)|(${N})\s*[-–]\s*(${N})|([+-]?${N})`, "g");
const number = (text: string) => Number(text.replace(",", "."));

/** "+(25-27) to Dexterity" → "# to dexterity", from 25 to 27. */
export function wording(line: string): Wording {
  const values: Wording["values"] = [];
  const text = line.replace(VALUES, (_, rolled, low, high, first, second, alone) => {
    if (low !== undefined) values.push([number(low), number(high)]);
    else for (const value of [rolled, first, second, alone]) if (value !== undefined) values.push([number(value), number(value)]);
    return "#";
  });
  return { text: text.toLowerCase().replace(/[^a-z#%]+/g, " ").trim(), values };
}

export const tiersOf = (family: ModFamily): ModTier[] => (family.allTiers.length ? family.allTiers : family.tiers);

/** The best tier that can have these values. */
function tierWith(read: Wording["values"], family: ModFamily): Pick<ModifierMatch, "tier" | "rank" | "roll"> {
  const tiers = tiersOf(family);
  for (const [index, tier] of tiers.entries()) {
    const { values } = wording(tier.text);
    const fits = values.length > 0 && values.length === read.length && values.every(([low, high], at) => read[at][0] >= low && read[at][1] <= high);
    if (!fits) continue;
    const [low, high] = values[0];
    return { tier, rank: index + 1, roll: high > low ? (read[0][0] - low) / (high - low) : 1 };
  }
  return {};
}

/** Below this, a line is about something else. */
const ALIKE = 0.8;

/** From top to bottom. A modifier of several lines has them one under the other. */
export function matchModifiers(lines: ScreenLine[], families: ModFamily[]): ModifierMatch[] {
  const read = inReadingOrder(lines)
    .map((line) => ({ line, said: repaired(line.text), ...wording(repaired(line.text)) }))
    .filter(({ text }) => text.replace(/[^a-z]/g, "").length >= 6);
  const known = families.map((family) => ({ family, lines: tiersOf(family)[0].text.split("\n").map((line) => wording(line).text) }));

  const found: ModifierMatch[] = [];
  for (let at = 0; at < read.length; ) {
    let best = { family: undefined as ModFamily | undefined, lines: 1, alike: 0 };
    for (const { family, lines } of known) {
      if (at + lines.length > read.length) continue;
      const alike = lines.reduce((sum, line, below) => sum + likeness(read[at + below].text, line, lines.length > 1 ? 0 : ALIKE), 0) / lines.length;
      if (alike > best.alike || (alike === best.alike && lines.length > best.lines)) best = { family, lines: lines.length, alike };
    }
    const own = read.slice(at, at + (best.alike >= ALIKE ? best.lines : 1));
    at += own.length;
    if (!best.family || best.alike < ALIKE) continue;
    const boxes = own.map(({ line }) => line);
    const x = Math.min(...boxes.map((box) => box.x));
    found.push({
      x, y: boxes[0].y, width: Math.max(...boxes.map(rightOf)) - x, height: boxes[0].height,
      text: own.map(({ said }) => said).join("\n"), family: best.family,
      ...tierWith(own.flatMap(({ values }) => values), best.family),
    });
  }
  return found;
}
