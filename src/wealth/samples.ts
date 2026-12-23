// What the tests of Wealth are about: two tabs, and a few currencies with their prices.

import { addReading, emptyArchive, type Archive, type Quote } from "./archive";
import { parseCounter } from "./count";
import type { PlayedMark } from "./played";
import type { ReadSlot } from "./reader";

export const MINUTE = 60_000, HOUR = 60 * MINUTE;
/** A divine is 200 exalted, and prices are in halves of an exalted. */
export const QUOTE: Quote = { league: "Standard", fetchedAt: 7, values: { "Divine Orb": 400, "Chaos Orb": 20, "Vaal Orb": 1 }, units: { exalted: 2, divine: 400 } };
export const withTabs = (...names: string[]): Archive => ({ ...emptyArchive(), tabs: names.map((name) => ({ id: name, name, league: "Standard" })) });
/** Each count as the game writes it. "?": it couldn't be read. "0": the cell is empty. */
export const slotsOf = (counts: Record<string, string>): ReadSlot[] =>
  Object.entries(counts).map(([name, text]) => ({ slot: name, name, count: text === "0" ? { kind: "exact", value: 0 } : parseCounter(text) }));
export const read = (archive: Archive, tab: string, at: number, counts: Record<string, string>, played: PlayedMark | null = null) =>
  addReading(archive, tab, slotsOf(counts), QUOTE, at, played);
