// What the user's Currency tabs had each time they were read. It stays on this computer.
//
// Every reading makes a point: that tab as it is now, the league's other ones as they were last read, and the prices
// at that time. What a point is worth never changes after that.

import type { Count } from "./count";
import type { PlayedMark } from "./played";
import type { ReadSlot } from "./reader";

export interface Tab { id: string; name: string; league: string }
export interface Reading { at: number; /** By the currency's name. */ counts: Record<string, Count> }
/** In the unit of the league's prices, which is one of these. */
export interface Quote { league: string; fetchedAt: number; values: Record<string, number>; units: Partial<Record<"exalted" | "divine" | "chaos", number>> }
export interface Point {
  id: string;
  league: string;
  at: number;
  /** The one read. Null: it was removed since. */
  tabId: string | null;
  readings: Record<string, Reading>;
  quote: Omit<Quote, "league"> | null;
  played: PlayedMark | null;
}
export interface Archive { version: 2; tabs: Tab[]; points: Point[] }

const say = (text: string) => text;
export const DAMAGED = say("The saved Wealth data is damaged. Export it, then delete it to start again.");
/** Points kept of each league. */
export const MOST_POINTS = 200;

export const emptyArchive = (): Archive => ({ version: 2, tabs: [], points: [] });
export const lastOf = <T>(list: T[]): T | undefined => list[list.length - 1];
const plain = (name: string) => name.trim().toLowerCase();
export const isSameName = (one: string, other: string) => plain(one) === plain(other);
const of = <T extends { league: string }>(list: T[], league: string) => list.filter((one) => isSameName(one.league, league));
export const tabsOf = ({ tabs }: Archive, league: string) => of(tabs, league);
export const pointsOf = ({ points }: Archive, league: string) => of(points, league);

// ---- Changes: each gives a new archive

export function addTab(archive: Archive, written: string, league: string): { archive: Archive; id: string } {
  const name = written.trim();
  if (!name) throw new Error(say("Give the tab a name."));
  if (tabsOf(archive, league).some((tab) => isSameName(tab.name, name))) throw new Error(say("A tab already has this name."));
  const id = crypto.randomUUID();
  return { archive: { ...archive, tabs: [...archive.tabs, { id, name, league }] }, id };
}

/** With all that was read of it. A point that had nothing else goes too. */
export function removeTab(archive: Archive, id: string): Archive {
  const points = archive.points.flatMap((point) => {
    if (!point.readings[id]) return [point];
    const readings = { ...point.readings };
    delete readings[id];
    if (!Object.keys(readings).length) return [];
    return [{ ...point, readings, tabId: point.tabId === id ? null : point.tabId }];
  });
  return { ...archive, tabs: archive.tabs.filter((tab) => tab.id !== id), points };
}

export function addReading(archive: Archive, tabId: string, slots: ReadSlot[], quote: Quote, at: number, played: PlayedMark | null): Archive {
  const tab = archive.tabs.find(({ id }) => id === tabId);
  if (!tab) throw new Error(say("Choose the tab open in the game."));
  const { league } = tab;
  if (!isSameName(league, quote.league)) throw new Error(say("These prices are for another league."));

  const readings: Point["readings"] = {};
  const before = lastOf(pointsOf(archive, league))?.readings ?? {};
  for (const { id } of tabsOf(archive, league)) if (before[id]) readings[id] = before[id];
  readings[tabId] = { at, counts: Object.fromEntries(slots.map(({ name, count }) => [name, count])) };

  const values: Quote["values"] = {};
  for (const { counts } of Object.values(readings)) for (const name of Object.keys(counts)) if (name in quote.values) values[name] = quote.values[name]!;
  const { fetchedAt, units } = quote;
  const point: Point = { id: crypto.randomUUID(), league, at, tabId, readings, quote: { fetchedAt, values, units }, played };

  // The prices are fetched again in the same objects: the point needs its own.
  const points = [...archive.points, JSON.parse(JSON.stringify(point)) as Point];
  const tooMany = new Set(of(points, league).slice(0, -MOST_POINTS));
  return { ...archive, points: points.filter((point) => !tooMany.has(point)) };
}

// ---- On this computer

export const ARCHIVE_KEY = "garimpo.wealth2";
/** The format before. Nothing reads it, but to delete everything is to delete it too. */
const OLDER_KEY = "garimpo.wealth1";

const isText = (value: unknown) => typeof value === "string";
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isCount = (value: unknown) => isObject(value) && (
  value.kind === "unknown"
  || (value.kind === "exact" && Number.isFinite(value.value))
  || (value.kind === "approximate" && Number.isFinite(value.lower) && Number.isFinite(value.upperExclusive)));
const isReading = (value: unknown) => isObject(value) && Number.isFinite(value.at) && isObject(value.counts) && Object.values(value.counts).every(isCount);
const isTab = (value: unknown) => isObject(value) && isText(value.id) && isText(value.name) && isText(value.league);
const isPoint = (value: unknown) => isObject(value) && isText(value.id) && isText(value.league) && Number.isFinite(value.at)
  && (value.quote === null || (isObject(value.quote) && isObject(value.quote.values) && isObject(value.quote.units)))
  && isObject(value.readings) && Object.values(value.readings).every(isReading);
const isArchive = (value: unknown): value is Archive => isObject(value) && value.version === 2
  && Array.isArray(value.tabs) && value.tabs.every(isTab) && Array.isArray(value.points) && value.points.every(isPoint);

/** Throws when what is there can't be read. It is left as it is. */
export function loadArchive(storage: Pick<Storage, "getItem">): Archive {
  const text = storage.getItem(ARCHIVE_KEY);
  if (text === null) return emptyArchive();
  let archive: unknown;
  try {
    archive = JSON.parse(text);
  } catch {
    // As damaged as one that can be parsed and isn't an archive.
  }
  if (!isArchive(archive)) throw new Error(DAMAGED);
  return archive;
}
export const saveArchive = (storage: Pick<Storage, "setItem">, archive: Archive) => storage.setItem(ARCHIVE_KEY, JSON.stringify(archive));
export const deleteArchive = (storage: Pick<Storage, "removeItem">) => [ARCHIVE_KEY, OLDER_KEY].forEach((key) => storage.removeItem(key));
