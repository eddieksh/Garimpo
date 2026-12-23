import { describe, expect, it } from "vitest";
// @ts-expect-error Only the tests run on Node.
import { readFileSync } from "node:fs";
import { parseCounter } from "./count";
import layout from "./currency-layout.json";
import emptyCells from "./empty-templates.json";
import frames from "./frames.json";
import { readCurrency } from "./reader";
import { fromBase64, type Screen } from "./screen";
import shapes from "./stack-digits.json";

declare const process: { env: Record<string, string | undefined> };

type Sizes = Record<string, { height: number; startX: number[]; baseline: number[]; glyphs: Record<string, { w: number; data: string }> }>;
const SLOTS = Object.keys(layout.slots);

/** A Currency tab as the game would draw it: the frame of each cell, and the counts given. */
function drawn(height: 1080 | 1440, size: string, counts: Record<string, string>, moved = [0, 0]): Screen {
  const width = (height / 9) * 16, scale = height / 1440;
  const screen = { width, height, data: new Uint8Array(width * height * 4) };
  const dot = (x: number, y: number, value: number) => screen.data.fill(value, 4 * (y * width + x), 4 * (y * width + x) + 3);
  const frame = frames[0]!, ring = fromBase64(frame.data);
  const { startX, baseline, height: rows, glyphs } = (shapes as unknown as Record<string, Sizes>)[height]![size]!;
  for (const [dx, dy] of layout.signature as [number, number][]) {
    const left = Math.round((layout.origin[0]! + dx) * scale) + moved[0]!, top = Math.round((layout.origin[1]! + dy) * scale) + moved[1]!;
    for (let y = 0; y < frame.height * scale; y++) for (let x = 0; x < frame.width * scale; x++) dot(left + x, top + y, ring[Math.floor(y / scale) * frame.width + Math.floor(x / scale)]!);
    // What is in it is darker than the counts are.
    for (let y = 12 * scale; y < 80 * scale; y++) for (let x = 12 * scale; x < 80 * scale; x++) dot(left + Math.round(x), top + Math.round(y), 30 + ((x * 7 + y * 13) % 40));
    let at = left + Math.round(8 * scale) + startX[0]!;
    const row = top + Math.round(8 * scale) + baseline[0]! - rows + 1;
    for (const sign of counts[`${dx},${dy}`] ?? "") {
      const { w, data } = glyphs[sign] ?? { w: 4, data: "" };
      const pixels = fromBase64(data);
      // One this size has no shape of: white, low, with a dark edge.
      for (let y = 0; y < rows; y++) for (let x = 0; x < w; x++) dot(at + x, row + y, data ? pixels[y * w + x]! : y > rows - 7 && y < rows - 3 && x > 0 && x < 3 ? 255 : 0);
      at += w;
    }
  }
  return screen;
}

const COUNTS = ["1", "7", "10", "28", "93", "146", "505", "1234", "6789", "20", "40", "8", "300", "5K", "12K", "480K"];
const TEXT_SIZES: [1080 | 1440, string][] = [[1080, "normal"], [1080, "large"], [1080, "verylarge"], [1440, "normal"], [1440, "medium"], [1440, "large"], [1440, "verylarge"]];

describe("the Currency tab", () => {
  it.each(TEXT_SIZES)("at %ip, with %s text: every count, wherever the tab is moved to a little", (height, size) => {
    const counts = Object.fromEntries(SLOTS.map((slot, place) => [slot, COUNTS[place % COUNTS.length]!]));
    for (const moved of [[0, 0], [5, -4]]) {
      const read = readCurrency(drawn(height, size, counts, moved));
      expect(read.map(({ slot, name }) => [slot, name])).toEqual(expect.arrayContaining(Object.entries(layout.slots)));
      for (const { slot, count } of read) expect([slot, counts[slot], count]).toEqual([slot, counts[slot], parseCounter(counts[slot]!)]);
    }
  });

  it.each(TEXT_SIZES)("at %ip, with %s text: a decimal point is read, or the count is unknown, but never ten times what it is", (height, size) => {
    const counts = Object.fromEntries(SLOTS.map((slot, place) => [slot, `${1 + place * 3}.${place % 10}K`]));
    for (const { slot, count } of readCurrency(drawn(height, size, counts))) expect([parseCounter(counts[slot]!), { kind: "unknown" }]).toContainEqual(count);
  });

  it("a cell with no count isn't an empty one", () => {
    const read = readCurrency(drawn(1080, "normal", { [SLOTS[0]!]: "15", [SLOTS[5]!]: "8" }));
    expect(read.filter(({ count }) => count.kind !== "unknown").map(({ slot, count }) => [slot, count])).toEqual([[SLOTS[0], { kind: "exact", value: 15 }], [SLOTS[5], { kind: "exact", value: 8 }]]);
  });

  it("one that looks as the game draws it with nothing in it is empty, and only that one", () => {
    const { slot, height, data } = emptyCells[0]!;
    const screen = drawn(height as 1080, "normal", { [SLOTS[0]!]: "15" });
    const pixels = fromBase64(data), scale = height / 1440;
    const [dx, dy] = slot.split(",").map(Number) as [number, number];
    const left = Math.round((layout.origin[0]! + dx) * scale), top = Math.round((layout.origin[1]! + dy) * scale);
    let place = 0;
    for (let y = 8; y < 84; y += 4) for (let x = 8; x < 84; x += 4) for (let colour = 0; colour < 3; colour++)
      screen.data[4 * ((top + Math.round(y * scale)) * screen.width + left + Math.round(x * scale)) + colour] = pixels[place++]!;
    const empty = readCurrency(screen).filter(({ count }) => count.kind === "exact" && count.value === 0);
    expect(empty.map((read) => read.slot)).toEqual([slot]);
  });

  it("another tab, one that is covered, or a window of another size", () => {
    const screen = drawn(1080, "normal", {});
    expect(() => readCurrency({ ...screen, data: new Uint8Array(screen.data.length).fill(40) })).toThrow(/layout/);
    screen.data.fill(0, 0, 4 * screen.width * 400);
    expect(() => readCurrency(screen)).toThrow(/layout/);
    expect(() => readCurrency({ width: 866, height: 1014, data: new Uint8Array() })).toThrow(/dimensions/);
    expect(() => readCurrency({ ...screen, data: screen.data.subarray(4) })).toThrow(/dimensions/);
  });
});

// Real pictures of the game: scripts/wealth-fixtures.py downloads them.
const directory = process.env.WEALTH_FIXTURES;
describe.skipIf(!directory)("the public reference pictures", () => {
  const picture = (name: string): Screen => {
    const data = new Uint8Array(readFileSync(`${directory}/wealth-${name}.bgra`));
    const height = data.length === 1920 * 1080 * 4 ? 1080 : 1440;
    return { width: (height / 9) * 16, height, data };
  };
  /** How many of the 37 are read, at least. The others are unknown. */
  it.each([
    ["currency", 34], ["1080_currency_text_large", 33], ["1080_currency_text_verylarge", 35],
    ["currency_art_near_count", 34], ["currency_art_under_count", 36], ["1440_currency_text_large", 36], ["1440_currency_text_verylarge", 37],
  ])("%s: no wrong count, and %i that are right", (name, least) => {
    const { slots } = JSON.parse(readFileSync(`${directory}/wealth-${name}-expected.json`, "utf8")) as { slots: Record<string, number> };
    const known = readCurrency(picture(name)).filter(({ count }) => count.kind !== "unknown");
    for (const { slot, count } of known) expect([slot, count]).toEqual([slot, { kind: "exact", value: slots[slot] }]);
    expect(known.length).toBeGreaterThanOrEqual(least);
  });
  it("the Runes tab isn't it", () => expect(() => readCurrency(picture("non-currency"))).toThrow(/layout/));
});
