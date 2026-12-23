/** Which things of a known name were read on the screen: runes, orbs, essences… */
import { letters, likeness, repaired, words } from "./likeness";
import { boxOf, inReadingOrder, samePlace, type Box, type ScreenLine } from "./lines";

export interface NameMatch extends Box {
  /** As it was given. */
  name: string;
  /** The whole line, as read. */
  text: string;
  /** "3x": how many of it. */
  count: number;
}

/** "3x" or "x3". A 1 is often read as a letter. */
const STACK = /(?:^|\s)([\dlI]+)\s*[xX×](?=\s)|(?:^|\s)[xX×]\s*(\d+)(?!\S)/;
/** Rewards that are gems say of which kind: "Skill: Skyfall" isn't the rune of that name. */
const GEM = /^\s*(skill|support)\s*[:;]/i;
const gemKind = (text: string) => GEM.exec(text)?.[1].toLowerCase();
const numbersIn = (text: string): string[] => text.match(/\d+/g) ?? [];

/** Below this, it is another name. */
const ALIKE = 0.85;
/** Fewer letters could be a part of anything. */
const MIN_LETTERS = 4;
const MIN_LETTERS_WITHIN = 6;

/** From top to bottom. The name may have other text around it; the longest of those found is taken. */
export function matchNames(lines: ScreenLine[], names: string[]): NameMatch[] {
  const known = names
    .map((name) => ({ name, letters: letters(name), size: words(name).split(" ").length, numbers: numbersIn(name), gem: gemKind(name) }))
    .filter((one) => one.letters.length >= MIN_LETTERS);

  return inReadingOrder(lines).flatMap((line) => {
    const text = repaired(line.text);
    const [stack, before, after] = STACK.exec(text) ?? [""];
    const own = text.replace(stack, " ");
    const [gem, numbers, said] = [gemKind(text), numbersIn(own), words(own).split(" ")];
    /** That many of the line's words, wherever they are, without the spaces between them. */
    const parts = (count: number) => said.slice(count - 1).map((_, from) => said.slice(from, from + count).join(""));
    const bySize = new Map<number, string[]>();
    const partsOf = (count: number) => bySize.get(count) ?? bySize.set(count, parts(count)).get(count)!;

    let best = { name: "", worth: 0 };
    for (const one of known) {
      // "Level 19" is another gem than "Level 12", though nearly the same text.
      if (one.gem !== gem || one.numbers.some((number) => !numbers.includes(number))) continue;
      const within = one.letters.length >= MIN_LETTERS_WITHIN ? [one.size - 1, one.size, one.size + 1].filter((size) => size > 0).flatMap(partsOf) : [];
      const alike = Math.max(...[said.join(""), ...within].map((part) => likeness(part, one.letters, ALIKE)));
      const worth = alike * one.letters.length + one.numbers.length;
      if (alike >= ALIKE && worth > best.worth) best = { name: one.name, worth };
    }
    if (!best.name) return [];
    return [{ ...boxOf(line), name: best.name, text: line.text, count: stack ? Number((before ?? after).replace(/[lI]/g, "1")) : 1 }];
  });
}

/** The lines that are rewards too, "1x Vorana's Saga" or "Skill: Rain of Blades", but not among those found. */
export const otherRewards = (lines: ScreenLine[], found: NameMatch[]): ScreenLine[] =>
  lines.filter((line) => /^\s*([\dlI]+\s*[x×]\s+|(skill|support)\s*[:;]\s*)[a-z]{3}/i.test(repaired(line.text)) && !found.some((one) => samePlace(one, line)));
