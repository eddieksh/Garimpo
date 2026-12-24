// The game's currency exchange, as read on the screen: what is wanted, what is given for it, and the ratio the game
// says they go for now. No site has that number as it is this minute.
import { likeness, letters } from "./likeness";
import { rightOf, type Box, type ScreenLine } from "./lines";
import { matchNames } from "./name-match";

export interface ExchangeSeen {
  want: string;
  have: string;
  /** So many of what is wanted for so many of what is given. */
  ratio: [want: number, have: number];
  /** Where the title is, to write beside it. */
  title: Box;
}

/** What is far apart on a line of the screen is two things: Windows' reader may give them as one. */
function pieces(line: ScreenLine): ScreenLine[] {
  const { words = [], y, height } = line;
  if (words.length < 2) return [line];
  const parts: (typeof words)[] = [[words[0]!]];
  for (const word of words.slice(1)) {
    const part = parts[parts.length - 1]!, last = part[part.length - 1]!;
    if (word.x - rightOf({ ...last, y, height }) > height * 1.2) parts.push([word]);
    else part.push(word);
  }
  return parts.map((part) => {
    const last = part[part.length - 1]!;
    return { text: part.map(({ text }) => text).join(" "), x: part[0]!.x, y, width: last.x + last.width - part[0]!.x, height, words: part };
  });
}

const says = (line: ScreenLine, text: string) => likeness(letters(line.text), letters(text), 0.75) >= 0.75;
const middle = (box: Box) => box.x + box.width / 2;

/** "1.73 : 1", "1 : 1,250.5". A 1 is often read as a letter. */
export function readRatio(text: string): [number, number] | undefined {
  const [, a, b] = /^\s*([\dlIi|oO][\dlIi|oO.,]*)\s*[:;]\s*([\dlIi|oO][\dlIi|oO.,]*)\s*$/.exec(text) ?? [];
  const number = (read = "") => Number(read.replace(/[lIi|]/g, "1").replace(/[oO]/g, "0").replace(/,(?=\d{3}(\D|$))/g, "").replace(",", "."));
  const [want, have] = [number(a), number(b)];
  // One of them is always 1: anything else was misread.
  return want > 0 && have > 0 && (want === 1 || have === 1) ? [want, have] : undefined;
}

/** Undefined: it isn't open. With the title alone: it is, but not all of it could be read. */
export function readExchange(lines: ScreenLine[], names: string[]): ExchangeSeen | { title: Box; ratio?: undefined } | undefined {
  const all = lines.flatMap(pieces);
  // The title itself is often misread, for its ornaments.
  const heading = all.find((line) => says(line, "Market Ratio"));
  if (!heading || !["I Want", "I Have", "Place Order"].some((text) => all.some((line) => says(line, text)))) return undefined;
  /** The panel's sizes are told by the width of these two words, whatever the screen's. */
  const { width } = heading;
  const title = { x: heading.x, y: Math.round(heading.y - width * 0.4), width, height: heading.height };
  const under = (from: Box, most: number, beside: number) =>
    all.filter((line) => line.y > from.y && line.y < from.y + width * most && Math.abs(middle(line) - middle(heading)) < width * beside).sort((a, b) => a.y - b.y);
  const ratioLine = under(heading, 0.4, 0.5).find((line) => readRatio(line.text));
  const ratio = ratioLine && readRatio(ratioLine.text);
  if (!ratio) return { title };
  // The orders placed are listed further down.
  const found = matchNames(under(ratioLine, 0.7, 3.5), names);
  const want = found.find((one) => middle(one) < middle(heading)), have = found.find((one) => middle(one) > middle(heading));
  return want && have && want.name !== have.name ? { want: want.name, have: have.name, ratio, title } : { title };
}
