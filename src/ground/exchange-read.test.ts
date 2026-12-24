import { describe, expect, it } from "vitest";
import { readExchange, readRatio } from "./exchange-read";
import type { ScreenLine } from "./lines";
import real from "./fixtures/exchange.json";

const NAMES = ["Liquid Envy", "Liquid Disgust", "Chaos Orb", "Divine Orb", "Exalted Orb", "Envy"];
/** Its words, each with its place: as Windows' reader gives them. */
const line = (y: number, height: number, ...words: [text: string, x: number, width: number][]): ScreenLine => {
  const last = words[words.length - 1]!;
  return { text: words.map(([text]) => text).join(" "), x: words[0]![1], y, width: last[1] + last[2] - words[0]![1], height, words: words.map(([text, x, width]) => ({ text, x, width })) };
};
const WANT = line(103, 18, ["I", 143, 6], ["WANT", 155, 66]), HEADING = line(73, 18, ["MARKET", 443, 75], ["RATIO", 527, 67]);

it("reads a ratio, whatever a 1 was taken for", () => {
  expect(["1.73 : 1", "1.60: l", "I : 1,250.5", "1 : 18.05"].map(readRatio)).toEqual([[1.73, 1], [1.6, 1], [1, 1250.5], [1, 18.05]]);
  // Neither is 1: something was misread, and no price is better than a wrong one.
  for (const text of ["173 : 7", "Market Ratio", "1.73", "0 : 1", ""]) expect(readRatio(text)).toBeUndefined();
});

describe("the exchange on the screen", () => {
  it("is read from what Windows made of a player's own pictures", () => {
    expect(readExchange(real.buy, NAMES)).toMatchObject({ want: "Liquid Envy", have: "Chaos Orb", ratio: [1.73, 1] });
    expect(readExchange(real.sell, NAMES)).toMatchObject({ want: "Chaos Orb", have: "Liquid Disgust", ratio: [1.6, 1] });
  });
  it("is read from the row of the two items, even given as one line", () => {
    const row = line(156, 20, ["Liquid", 97, 58], ["Envy", 160, 44], ["1", 340, 8], ["1:1", 480, 38], ["1", 575, 8], ["Chaos", 733, 55], ["Orb", 793, 35]);
    expect(readExchange([WANT, HEADING, line(103, 16, ["1.73", 463, 40], [":", 510, 4], ["1", 526, 7]), row], NAMES))
      .toMatchObject({ want: "Liquid Envy", have: "Chaos Orb", ratio: [1.73, 1] });
  });
  it("isn't confused by the orders listed below, nor by another window beside it", () => {
    const lines = [
      WANT, HEADING, line(103, 16, ["1.60:1", 463, 70]), line(156, 20, ["Chaos", 97, 55], ["Orb", 157, 35]), line(156, 20, ["Liquid", 733, 58], ["Disgust", 796, 70]),
      line(420, 20, ["Liquid", 97, 58], ["Envy", 160, 44]), line(150, 20, ["Divine", 1500, 60], ["Orb", 1565, 35]),
    ];
    expect(readExchange(lines, NAMES)).toMatchObject({ want: "Chaos Orb", have: "Liquid Disgust", ratio: [1.6, 1] });
  });
  it("says when it is open but unreadable, and nothing when it isn't", () => {
    expect(readExchange([WANT, HEADING], NAMES)).toEqual({ title: expect.objectContaining({ x: 443 }) });
    expect(readExchange([WANT, HEADING, line(103, 16, ["1.60:1", 463, 70])], NAMES)?.ratio).toBeUndefined();
    expect(readExchange([line(10, 20, ["Divine", 1, 60], ["Orb", 65, 30])], NAMES)).toBeUndefined();
  });
});
