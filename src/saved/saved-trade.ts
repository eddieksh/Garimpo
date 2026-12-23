// A search on the trade site, to the file and back. The site changes with the game: what it no longer has is left out, for it
// would refuse the whole search.

import { GROUP_TYPES, emptySearch, sortChoices, type AdvancedSearch, type FilterValue, type StatGroup, type StatRow } from "../trade/advanced-search";
import { emptyExchange, exchangeName, knownExchange, type ExchangeSearch } from "../trade/exchange-search";
import { SECTIONS, STATUSES, filterOf, knownName, knownStat, optionText, statText } from "../trade/site-lists";
import { Problems, asSaved, fieldsOf, is, listOf, pick, textsOf, type Fields, type Problem, type SavedAbout } from "./entry";

const say = (text: string) => text;

export interface TradeForm {
  tab: "items" | "exchange";
  search: AdvancedSearch;
  exchange: ExchangeSearch;
  /** "": that of the options, whichever it is by then. */
  league: string;
}

const firstLine = (text: string) => text.split("\n")[0]!;

/** In a few of the site's words; "": it asks for nothing. */
export function tradeLabel({ tab, search, exchange }: TradeForm): string {
  if (tab === "exchange") {
    const some = (ids: string[]) => ids.slice(0, 2).map(exchangeName).join(", ") + (ids.length > 2 ? "…" : "");
    return exchange.want.length ? [some(exchange.have), some(exchange.want)].filter(Boolean).join(" → ") : "";
  }
  const { name, type, term, filters, stats } = search;
  const category = filters.type_filters?.category?.option;
  const what = [name, type].filter(Boolean).join(", ") || term.trim() || (category ? optionText("type_filters", "category", category) : "");
  const [first, ...more] = stats.flatMap(({ disabled, rows }) => (disabled ? [] : rows.filter((row) => !row.disabled)));
  return [what, first && firstLine(statText(first.id)) + (more.length ? ", …" : "")].filter(Boolean).join(": ");
}
export const aboutTrade = (form: TradeForm): SavedAbout => ({ label: tradeLabel(form) });

/** With the names of what it asks for: one the site drops can still be called by it. */
export function packTrade(form: TradeForm): unknown {
  const { search: { stats }, exchange: { have, want } } = form;
  const names = [...stats.flatMap(({ rows }) => rows.map(({ id }) => [id, statText(id)])), ...[...have, ...want].map((id) => [`exchange.${id}`, exchangeName(id)])];
  return asSaved({ ...form, names: Object.fromEntries(names) });
}

/** `status`: the way to buy of the options, where the saved one is gone. Undefined: there is no search in it. */
export function openTrade(data: unknown, version: unknown, status: string): { form: TradeForm; problems: Problem[] } | undefined {
  const source = fieldsOf(data);
  if (!is.fields(source.search) && !is.fields(source.exchange)) return undefined;
  const reader = new Reader(new Problems(version), fieldsOf(source.names), status);
  const form: TradeForm = {
    tab: source.tab === "exchange" ? "exchange" : "items",
    search: is.fields(source.search) ? reader.search(source.search) : emptySearch(status),
    exchange: is.fields(source.exchange) ? reader.exchange(source.exchange) : emptyExchange(status),
    league: is.text(source.league) ? source.league : "",
  };
  return { form, problems: reader.problems.all };
}

class Reader {
  constructor(readonly problems: Problems, private readonly names: Fields, private readonly otherwise: string) {}

  private name(id: string, key = id) {
    const name = this.names[key];
    return is.text(name) ? firstLine(name) : id;
  }
  private status(saved: unknown): string {
    const known = STATUSES.find(({ id }) => id === saved)?.id;
    this.problems.add(saved !== undefined && !known, say("Its listing type is no longer on the trade site: the one of your options is used."));
    return known ?? this.otherwise;
  }

  search(from: Fields): AdvancedSearch {
    const search: AdvancedSearch = { ...emptySearch(this.status(from.status)), ...pick(from, is.text, "term", "name", "type", "disc") };
    const { name, type } = search;
    this.problems.add(!!(name || type) && !knownName(name, type), say("{name} is no longer in the trade site's item names: the search may be refused or find nothing."), { name: [name, type].filter(Boolean).join(" ") });
    search.filters = this.filters(fieldsOf(from.filters));
    search.off = textsOf(from.off).filter((id) => SECTIONS.some((section) => section.id === id));
    if (Array.isArray(from.stats)) search.stats = this.stats(from.stats);

    const { key, dir } = fieldsOf(from.sort);
    const order = sortChoices(search).find((choice) => choice.key === key);
    if (order) search.sort = { key: order.key, dir: dir === "desc" ? dir : "asc" };
    this.problems.add(key !== undefined && !order, say("Its sort order can no longer be used: sorted by price."));
    return search;
  }

  private filters(from: Fields): AdvancedSearch["filters"] {
    const gone: string[] = [];
    const filters: AdvancedSearch["filters"] = {};
    for (const [section, asked] of Object.entries(from)) for (const [id, value] of Object.entries(fieldsOf(asked))) {
      const filter = filterOf(section, id);
      const saved = fieldsOf(value);
      const known: FilterValue = {
        ...(filter?.minMax && pick(saved, is.number, "min", "max")),
        ...(filter?.option?.options.some((one) => one.id !== null && one.id === saved.option) && { option: saved.option as string }),
        ...(filter?.input && saved.input !== "" && pick(saved, is.text, "input")),
      };
      if (Object.keys(known).length) (filters[section] ??= {})[id] = known;
      const lost = Object.keys(saved).filter((field) => !(field in known) && saved[field] !== "");
      if (lost.length) gone.push([filter?.text ?? id, lost.includes("option") && is.text(saved.option) ? saved.option : ""].filter(Boolean).join(" "));
    }
    this.problems.add(gone, say("Filters no longer on the trade site, or that can't be read, are left out: {names}."));
    return filters;
  }

  private stats(from: unknown[]): StatGroup[] {
    const gone: string[] = [];
    let lost = 0;
    const readRow = (value: unknown): StatRow[] => {
      const row = fieldsOf(value);
      const { id } = row;
      if (!is.text(id) || !id) return lost++, [];
      const known = knownStat(id);
      if (!known) gone.push(this.name(id));
      // It stays in sight, switched off.
      return [{ id, ...pick(row, is.number, "min", "max", "weight"), ...((row.disabled === true || !known) && { disabled: true }) }];
    };
    const groups = from.flatMap((value): StatGroup[] => {
      const group = fieldsOf(value);
      const type = GROUP_TYPES.find(({ id }) => id === group.type)?.id;
      if (!type) return lost++, [];
      return [{ type, ...pick(group, is.number, "min", "max"), ...(group.disabled === true && { disabled: true }), rows: listOf(group.rows).flatMap(readRow) }];
    });
    this.problems.add(gone, say("No longer among the trade site's modifiers, so switched off: {names}."));
    this.problems.add(lost, say("{n} modifiers or groups can't be read: they are left out."), { n: lost });
    return groups;
  }

  exchange(from: Fields): ExchangeSearch {
    const [have, want] = [textsOf(from.have), textsOf(from.want)];
    this.problems.add([...have, ...want].filter((id) => !knownExchange(id)).map((id) => this.name(id, `exchange.${id}`)), say("No longer on the bulk exchange, left out: {names}."));
    return {
      ...emptyExchange(this.status(from.status)),
      have: have.filter(knownExchange), want: want.filter(knownExchange),
      ...pick(from, is.number, "minimum"), ...pick(from, is.boolean, "fulfillable", "collapse"), ...pick(from, is.text, "account"),
    };
  }
}
