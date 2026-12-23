// The official trade site's own lists: its filters with their choices, its stats, the names of its items. They are in
// trade-data.json, which scripts/build-trade-data.mjs makes.

import tradeData from "../data/trade-data.json";

export interface TradeFilterDef {
  id: string;
  text?: string;
  tip?: string;
  /** From one number to another. */
  minMax?: boolean;
  /** The one without an id is what the site does when nothing is asked. */
  option?: { options: { id: string | null; text: string }[] };
  /** Written by the user. */
  input?: { placeholder?: string };
}
export interface TradeFilterGroup {
  id: string;
  title?: string;
  filters: TradeFilterDef[];
}
interface Labelled<Entry> { id: string; label: string; entries: Entry[] }
interface SiteLists {
  fetchedAt: string;
  filters: TradeFilterGroup[];
  statGroups: { id: string; label: string }[];
  /** `groups`: by their place in statGroups. */
  stats: [id: string, text: string, groups: number[]][];
  items: Labelled<[type: string, name?: string, version?: string]>[];
  exchange: Labelled<[id: string, name: string, icon: string]>[];
}
export const TRADE_DATA = tradeData as unknown as SiteLists;

// ---- Filters

/** How an offer can be bought. The site has it apart from the other filters. */
export const STATUSES = TRADE_DATA.filters.find(({ id }) => id === "status_filters")!.filters[0]!.option!.options as { id: string; text: string }[];
export const SECTIONS = TRADE_DATA.filters.filter(({ id }) => id !== "status_filters");
export const filterOf = (section: string, id: string) => SECTIONS.find((one) => one.id === section)?.filters.find((filter) => filter.id === id);
export const optionText = (section: string, id: string, option: string) => filterOf(section, id)?.option?.options.find((one) => one.id === option)?.text ?? option;

const wordsOf = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean);
const hasEach = (words: string[], text: string) => words.every((word) => text.includes(word));

/** In English, and as the user sees it. */
export function filterMatches({ title }: TradeFilterGroup, { text, tip, option }: TradeFilterDef, typed: string, translate = (text: string) => text): boolean {
  const choices = option?.options.map((choice) => choice.text) ?? [];
  // Nobody looks for a filter by its "Yes".
  const said = [title, text, tip, ...(choices.includes("Yes") ? [] : choices)].filter((one): one is string => !!one);
  return hasEach(wordsOf(typed), [...said, ...said.map((one) => translate(one))].join(" ").toLowerCase());
}

// ---- Stats

export interface StatChoice {
  id: string;
  text: string;
  group: string;
}
export const STATS: readonly StatChoice[] = TRADE_DATA.statGroups.flatMap(({ id: kind, label: group }, place) =>
  TRADE_DATA.stats.flatMap(([id, text, groups]) => (groups.includes(place) ? [{ id: `${kind}.${id}`, text, group }] : [])));
const texts = new Map([...STATS].reverse().map(({ id, text }) => [id, text]));
const groupNames = new Map(TRADE_DATA.statGroups.map(({ id, label }) => [id, label]));
const kindOf = (id: string) => id.split(".")[0]!;
export const statText = (id: string) => texts.get(id) ?? id;
export const statGroupName = (id: string) => groupNames.get(kindOf(id)) ?? "";
export const knownStat = (id: string) => texts.has(id);

interface Found<T> { found: T[]; total: number }
/** What starts with what was typed, then the shortest: "to maximum Life" before "to maximum Life per …". */
function best<T>(all: readonly T[], text: (one: T) => string, typed: string, limit: number): Found<T> {
  const rank = (one: T) => text(one).length - (text(one).startsWith(typed) ? 1e6 : 0);
  const ranked = all.map((one) => ({ one, rank: rank(one) })).sort((a, b) => a.rank - b.rank);
  return { found: ranked.slice(0, limit).map(({ one }) => one), total: all.length };
}

/** Lowered once: there are nine thousand, looked through at each letter typed. */
const lowered = new Map(STATS.map((stat) => [stat, stat.text.toLowerCase()]));
/** A number typed is any number. */
export function findStats(typed: string, group = "", limit = 40): Found<StatChoice> {
  const words = wordsOf(typed.replace(/[+-]?\d+(?:[.,]\d+)?/g, "#"));
  if (!words.length && !group) return { found: [], total: 0 };
  const all = STATS.filter((stat) => (group === "" || stat.group === group) && hasEach(words, lowered.get(stat)!));
  return best(all, (stat) => lowered.get(stat)!.replace(/^[+#% ]+/, ""), words.join(" "), limit);
}

// ---- Items

export interface NameChoice {
  type: string;
  /** A unique's. */
  name: string;
  /** Another version of it: "legacy". */
  disc: string;
  group: string;
}
const names = TRADE_DATA.items.flatMap(({ label: group, entries }) =>
  entries.map(([type, name = "", disc = ""]) => ({ choice: { type, name, disc, group }, text: [name, type, disc].join(" ").trim().toLowerCase() })));
export const knownName = (name: string, type: string) => names.some(({ choice }) => (!name || choice.name === name) && (!type || choice.type === type));
export function findNames(typed: string, limit = 30): Found<NameChoice> {
  const words = wordsOf(typed);
  if (!words.length) return { found: [], total: 0 };
  const { found, total } = best(names.filter(({ text }) => hasEach(words, text)), ({ text }) => text, words.join(" "), limit);
  return { found: found.map(({ choice }) => choice), total };
}
