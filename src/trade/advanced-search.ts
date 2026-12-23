// Everything the trade site's own form can ask, as it is being filled in, and the question it makes. What the site takes
// was tried on it on 22 December 2026.

import type { ModData } from "../data/game-data";
import type { CopiedItem } from "../item/item";
import { DEFAULT_TRADE_OPTIONS, type TradeOptions } from "./search-options";
import { SECTIONS, optionText, statText } from "./site-lists";
import { presetPicks, tradeQuery, tradeUrl, withDefaults, type Picks } from "./trade-query";
import { tradeRows, type TradeRows } from "./trade-rows";

/** Tells src/i18n/i18n-sources.test.ts that this text goes through t(). */
const say = (text: string) => text;

export interface Range { min?: number; max?: number }
export interface FilterValue extends Range {
  option?: string;
  input?: string;
}
export type StatGroupType = "and" | "not" | "if" | "count" | "weight" | "weight2";
export interface StatRow extends Range {
  id: string;
  /** In a weighted sum: what each point of it counts for. */
  weight?: number;
  disabled?: boolean;
}
/** `min` and `max`: how many of its rows, or the sum of them. */
export interface StatGroup extends Range {
  type: StatGroupType;
  rows: StatRow[];
  disabled?: boolean;
}
export interface AdvancedSearch {
  status: string;
  /** Looked for in all the item's text. */
  term: string;
  name: string;
  type: string;
  disc: string;
  /** By section, then by filter. Only those that ask something. */
  filters: Record<string, Record<string, FilterValue>>;
  /** Sections that don't count for now. */
  off: string[];
  stats: StatGroup[];
  sort: { key: string; dir: "asc" | "desc" };
}

export const GROUP_TYPES: { id: StatGroupType; name: string; help: string }[] = [
  { id: "and", name: say("And"), help: say("Every modifier ticked here.") },
  { id: "not", name: say("Not"), help: say("None of the modifiers ticked here.") },
  { id: "if", name: say("If"), help: say("Modifiers that must be in range when the item has them; an item without them stays in.") },
  { id: "count", name: say("Count"), help: say("At least min (and at most max) of the modifiers ticked here.") },
  { id: "weight", name: say("Weighted Sum"), help: say("Each modifier's value times its weight, added up: the sum must be between min and max.") },
  { id: "weight2", name: say("Weighted Sum v2"), help: say("The site's second version of the weighted sum.") },
];
export const isWeighted = (type: StatGroupType) => type.startsWith("weight");
/** The site answers a weighted sum only to who is logged in. */
export const needsLogin = ({ stats }: AdvancedSearch) => stats.some(({ type, disabled, rows }) => isWeighted(type) && !disabled && rows.some((row) => !row.disabled));

export const newGroup = (type: StatGroupType = "and"): StatGroup => (type === "count" ? { type, min: 1, rows: [] } : { type, rows: [] });
const cheapestFirst = (): AdvancedSearch["sort"] => ({ key: "price", dir: "asc" });
export const emptySearch = (status: string = DEFAULT_TRADE_OPTIONS.saleType): AdvancedSearch =>
  ({ status, term: "", name: "", type: "", disc: "", filters: {}, off: [], stats: [newGroup()], sort: cheapestFirst() });

/** What is left with nothing asked goes. */
export function setFilter(search: AdvancedSearch, section: string, id: string, change: FilterValue): void {
  const { [id]: before, ...others } = search.filters[section] ?? {};
  const value = Object.fromEntries(Object.entries({ ...before, ...change }).filter(([, asked]) => asked !== undefined && asked !== ""));
  search.filters = { ...search.filters, [section]: Object.keys(value).length ? { ...others, [id]: value } : others };
}

// ---- To the site's question, and back

type Json = Record<string, any>;
const rangeOf = ({ min, max }: Range): Range => ({ ...(Number.isFinite(min) && { min }), ...(Number.isFinite(max) && { max }) });
const isEmpty = (value: object) => Object.keys(value).length === 0;

/** `all`: with what is switched off too, for the site's form to show it so. Garimpo itself asks without. */
export function buildQuery(search: AdvancedSearch, all = false): { query: Json; sort: Record<string, string> } {
  const { status, name, type, disc, sort } = search;
  const term = search.term.trim();
  const version = (option: string) => (disc ? { option, discriminator: disc } : option);
  const filters = Object.fromEntries(SECTIONS.flatMap(({ id: section, filters: known }) => {
    const [asked, disabled] = [search.filters[section] ?? {}, search.off.includes(section)];
    if (isEmpty(asked) || (disabled && !all)) return [];
    const values = known.flatMap(({ id, minMax, option, input }) => {
      const value = asked[id];
      if (!value) return [];
      return [[id, { ...(minMax && rangeOf(value)), ...(option && value.option !== undefined && { option: value.option }), ...(input && value.input && { input: value.input }) }]];
    });
    return [[section, { ...(disabled && { disabled }), filters: Object.fromEntries(values) }]];
  }));
  return {
    query: {
      status: { option: status },
      ...(term && { term }),
      ...(name && { name: version(name) }),
      ...(type && { type: name ? type : version(type) }),
      stats: (search.stats.length ? search.stats : [newGroup()]).map((group) => statQuery(group, all)),
      ...(!isEmpty(filters) && { filters }),
    },
    sort: { [sort.key]: sort.dir },
  };
}
/** An empty group stays: an order may be by "group 3". */
function statQuery({ type, rows, disabled, ...range }: StatGroup, all: boolean): Json {
  const weighted = isWeighted(type);
  const value = weighted || type === "count" ? rangeOf(range) : {};
  return {
    type,
    ...(!isEmpty(value) && { value }),
    ...(disabled && { disabled }),
    filters: rows.filter((row) => all || (!disabled && !row.disabled)).map((row) => ({
      id: row.id, value: weighted ? { weight: row.weight ?? 1 } : rangeOf(row), disabled: row.disabled === true,
    })),
  };
}

export function searchFromQuery(source: object): AdvancedSearch {
  const { query, sort = {} } = source as { query: Json; sort?: AdvancedSearch["sort"] | Json };
  const search = emptySearch(query.status?.option);
  const { term = "", name = "", type = "", filters = {}, stats = [] } = query;
  Object.assign(search, { term, name: name.option ?? name, type: type.option ?? type, disc: name.discriminator ?? type.discriminator ?? "" });
  for (const [section, { disabled, filters: asked = {} }] of Object.entries<Json>(filters)) {
    if (disabled) search.off.push(section);
    for (const [id, value] of Object.entries<FilterValue>(asked)) setFilter(search, section, id, value);
  }
  if (stats.length) {
    search.stats = stats.map(({ type, value = {}, disabled, filters: rows }: Json): StatGroup => ({
      type, ...rangeOf(value), ...(disabled && { disabled }),
      rows: rows.map(({ id, value = {}, disabled }: Json): StatRow => ({
        // One of a stat's choices: apart in the price check's question, "id|choice" in the site's list.
        id: value.option === undefined ? id : `${id}|${value.option}`,
        ...rangeOf(value), ...(value.weight !== undefined && { weight: value.weight }), ...(disabled && { disabled }),
      })),
    }));
  }
  const [order] = Object.entries(sort);
  if (order) search.sort = { key: order[0], dir: order[1] as "asc" | "desc" };
  return search;
}

/** Browsers don't open an address of any length: from here on, it goes without what is switched off. */
const LONGEST = 7000;
export function siteUrl(search: AdvancedSearch, league: string): string {
  const whole = tradeUrl(buildQuery(search, true), league);
  return whole.length > LONGEST ? tradeUrl(buildQuery(search), league) : whole;
}

// ---- Orders

/** All that the site takes: it refuses a search with another. */
export const SORTS: { key: string; name: string }[] = [
  { key: "price", name: say("Price") },
  { key: "indexed", name: say("Listing date") },
  { key: "ilvl", name: say("Item Level") },
  { key: "quality", name: say("Item Quality") },
  { key: "dps", name: say("Damage per Second") },
  { key: "pdps", name: say("Physical DPS") },
  { key: "edps", name: say("Elemental DPS") },
  { key: "aps", name: say("Attacks per Second") },
  { key: "crit", name: say("Critical Chance") },
  { key: "ar", name: say("Armour") },
  { key: "ev", name: say("Evasion") },
  { key: "es", name: say("Energy Shield") },
  { key: "lvl", name: say("Required Level") },
  { key: "gem_level", name: say("Gem Level") },
  { key: "map_tier", name: say("Waystone Tier") },
];
interface SortChoice { key: string; name: string; stat?: string; group?: number }
/** Those, and by a modifier or a sum the search has. */
export function sortChoices({ stats }: AdvancedSearch): SortChoice[] {
  const counting = stats.map((group, place) => ({ ...group, place })).filter(({ disabled }) => !disabled);
  const ids = counting.flatMap(({ type, rows }) => (type === "not" ? [] : rows.filter(({ disabled }) => !disabled).map(({ id }) => id)));
  return [
    ...SORTS,
    ...[...new Set(ids)].map((id) => ({ key: `stat.${id}`, name: say("Modifier: {stat}"), stat: statText(id) })),
    ...counting.filter(({ type }) => isWeighted(type)).map(({ place }) => ({ key: `statgroup.${place}`, name: say("Weighted sum of group {n}"), group: place + 1 })),
  ];
}
/** What it was ordered by may be gone. */
export function checkSort(search: AdvancedSearch): void {
  if (sortChoices(search).every(({ key }) => key !== search.sort.key)) search.sort = cheapestFirst();
}

// ---- All that is asked, in a list

export interface ActiveFilter {
  key: string;
  /** In the site's words, for t(). */
  label: string;
  value: string;
  off?: boolean;
  clear: (search: AdvancedSearch) => void;
}
function rangeText({ min, max }: Range): string {
  if (min === undefined) return max === undefined ? "" : `≤ ${max}`;
  if (max === undefined) return `≥ ${min}`;
  return min === max ? String(min) : `${min}–${max}`;
}

export function activeFilters({ term, name, type, disc, filters, off, stats }: AdvancedSearch): ActiveFilter[] {
  const said = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(" ");
  const text: ActiveFilter[] = term.trim() ? [{ key: "term", label: say("Text"), value: term.trim(), clear: (search) => { search.term = ""; } }] : [];
  const item: ActiveFilter[] = name || type
    ? [{ key: "name", label: say("Item"), value: said(name, type, disc && `(${disc})`), clear: (search) => { Object.assign(search, { name: "", type: "", disc: "" }); } }]
    : [];
  const sections = SECTIONS.flatMap(({ id: section, filters: known }) => known.flatMap(({ id, text = id }): ActiveFilter[] => {
    const value = filters[section]?.[id];
    if (!value) return [];
    const option = value.option === undefined ? "" : optionText(section, id, value.option);
    const nothing = { min: undefined, max: undefined, option: undefined, input: undefined };
    return [{ key: `${section}.${id}`, label: text, value: said(rangeText(value), option, value.input), off: off.includes(section), clear: (search) => setFilter(search, section, id, nothing) }];
  }));
  const modifiers = stats.flatMap(({ type, rows, disabled: off }, group) => rows.flatMap((row, place): ActiveFilter[] => {
    if (row.disabled) return [];
    const clear = (search: AdvancedSearch) => {
      search.stats[group]!.rows = search.stats[group]!.rows.filter((_, other) => other !== place);
      checkSort(search);
    };
    return [{ key: `stat.${group}.${place}`, label: statText(row.id).split("\n")[0]!, value: isWeighted(type) ? `× ${row.weight ?? 1}` : rangeText(row), off, clear }];
  }));
  return [...text, ...item, ...sections, ...modifiers];
}

// ---- From an item

/** What the item has, to show at the filters: by "section.filter". */
export type ItemHints = Record<string, number>;
export interface ItemStart {
  search: AdvancedSearch;
  hints: ItemHints;
}

/** With the modifiers that aren't ticked there too, switched off. */
export function startFromPriceCheck(item: CopiedItem, { rows }: TradeRows, picks: Picks, query: object): ItemStart {
  const search = searchFromQuery(query);
  const { itemLevel, quality, requiredLevel, stackSize, gem } = item;
  const own = {
    "type_filters.ilvl": itemLevel, "type_filters.quality": quality, "req_filters.lvl": requiredLevel, "misc_filters.stack_size": stackSize,
    "misc_filters.gem_level": gem?.level, "misc_filters.gem_sockets": gem?.supportSockets,
  };
  const hints: ItemHints = Object.fromEntries(Object.entries(own).flatMap(([key, value]) => (Number.isFinite(value) ? [[key, value!]] : [])));
  for (const { key, target: { kind, id }, value } of rows) {
    if (kind === "equipment") hints[`equipment_filters.${id}`] = value;
    else if (!gem && !picks[key]?.checked) search.stats[0]!.rows.push({ id, disabled: true, ...(!id.includes("|") && rangeOf(picks[key] ?? {})) });
  }
  if (item.unidentified) setFilter(search, "misc_filters", "identified", { option: "false" });
  return { search, hints };
}

export function startFromItem(item: CopiedItem, data: ModData, options: Partial<TradeOptions> = {}): ItemStart {
  const [all, found] = [withDefaults(item, options), tradeRows(item, data)];
  const picks = presetPicks(found, "similar", all);
  return startFromPriceCheck(item, found, picks, tradeQuery(found, picks, all, item));
}
