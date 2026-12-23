// The curve of the user's wealth, in the pixels it is drawn with.

import { amount, moment } from "./format";

export const CHART_HEIGHT = 190;
const TOP = 14, BOTTOM = 158, RIGHT = 10;
/** Of a letter of the chart, about. */
const LETTER = 6.4;
const APART = 12;

export interface DateLabel { x: number; text: string; anchor: "start" | "middle" | "end" }
/** The date under each point: of the last and the first, and of as many others as there is room for. */
export function datesUnder(points: { x: number; at: number }[], left: number, right: number): DateLabel[] {
  const [first, ...others] = points;
  if (!first) return [];
  const last = others.pop();
  const placed: { from: number; to: number; label: DateLabel }[] = [];
  for (const { x, at } of [...(last ? [last] : []), first, ...others]) {
    const text = moment(at, (last ?? first).at);
    const width = text.length * LETTER;
    const anchor = x - width / 2 < left ? "start" : x + width / 2 > right ? "end" : "middle";
    const from = x - { start: 0, middle: width / 2, end: width }[anchor];
    const isFree = placed.every((other) => from >= other.to + APART || from + width + APART <= other.from);
    if (isFree) placed.push({ from, to: from + width, label: { x, text, anchor } });
  }
  return placed.sort((one, other) => one.from - other.from).map(({ label }) => label);
}

export interface Chart {
  left: number;
  right: number;
  dots: { id: string; at: number; divines: number; x: number; y: number }[];
  /** Across it, with what they are worth. */
  levels: { y: number; text: string }[];
  dates: DateLabel[];
}
export function chartOf(points: { id: string; at: number; divines: number }[], width: number): Chart | undefined {
  if (!points.length) return undefined;
  const all = points.map(({ divines }) => divines);
  const [least, most] = [Math.min(...all), Math.max(...all)];
  // Some room over and under it. A flat one is in the middle.
  const room = (most - least) / 10 || Math.max(most / 20, 0.5);
  const [low, high] = [Math.max(0, least - room), most + room];
  const levels = [low, (low + high) / 2, high];
  const left = 14 + LETTER * Math.max(...levels.map((level) => amount(level).length)), right = width - RIGHT;

  const start = points[0]!.at, lasts = points[points.length - 1]!.at - start;
  const across = (at: number) => (lasts ? left + 6 + ((at - start) / lasts) * (right - left - 12) : (left + right) / 2);
  const up = (divines: number) => BOTTOM - ((divines - low) / (high - low)) * (BOTTOM - TOP);
  const dots = points.map((point) => ({ ...point, x: across(point.at), y: up(point.divines) }));
  return { left, right, dots, levels: levels.map((level) => ({ y: up(level), text: amount(level) })), dates: datesUnder(dots, left, right) };
}
