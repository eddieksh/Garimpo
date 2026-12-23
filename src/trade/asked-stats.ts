// The price check's list of stats, ready to be shown: which are in it, and what is said of each.

import { modData } from "../data/mod-data";
import { t } from "../i18n/i18n";
import type { CopiedItem } from "../item/item";
import { currentModTiers } from "../item/pools";
import { tiersTooltip } from "../item/tiers-tooltip";
import type { StatLine } from "./price-stats";
import type { RowPick } from "./trade-query";
import type { TradeRow, TradeRows } from "./trade-rows";

export interface AskedStat {
  key: string;
  pick: RowPick;
  /** In words of the site; `value` apart where the item's text doesn't have it. */
  label: string;
  value?: string;
  flag: boolean;
  /** Under the total it counts in. */
  nested: boolean;
  tag?: string;
  group: TradeRow["group"];
  /** Of it, or of what is in it: the best first. */
  tiers: number[];
  /** Why it isn't asked for. */
  why?: string;
  hint: string;
  /** What it is without the quality it is asked for with. */
  now?: number;
  /** A unique's: between what it can be at worst and at best. */
  roll?: { low: number; high: number };
  step: number;
}

/** Each stat in its place. Those that hardly change a price and those in a total only when `show`n, or ticked. */
export function placed(lines: StatLine[], isTicked: (row: TradeRow) => boolean, show: { hidden: boolean; parts: boolean }): (StatLine & { nested: boolean })[] {
  const tops = lines.filter(({ place, row }) => place === "main" || (place === "hidden" && (show.hidden || isTicked(row))));
  const parts = lines.filter(({ place, row }) => place === "part" && (show.parts || isTicked(row)));
  const at = (total: string) => parts.filter(({ row }) => row.partOf?.[0] === total);
  const homeless = parts.filter(({ row }) => !tops.some((top) => top.row.key === row.partOf?.[0]));
  const nest = (those: StatLine[]) => those.map((line) => ({ ...line, nested: true }));
  return [...tops.flatMap((top) => [{ ...top, nested: false }, ...nest(at(top.row.key))]), ...nest(homeless)];
}

const TAGS: Partial<Record<TradeRow["group"], string>> = { implicit: "Implicit", prefix: "Prefix", suffix: "Suffix", rune: "Rune", skill: "Skill", total: "Total" };
const SUMS = ["weapon", "defence", "total"];
const oneDecimal = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));

/** Says it for one item. */
export function statSayer(item: CopiedItem, { rows, unique }: TradeRows) {
  const byKey = new Map(rows.map((row) => [row.key, row]));
  const tiers = currentModTiers(item, modData);

  function hint({ key, partOf = [] }: TradeRow): string {
    const totals = partOf.map((total) => t(byKey.get(total)?.label ?? total)).join(", ");
    const place = Number(/^m(\d+)l/.exec(key)?.[1] ?? NaN);
    const family = Number.isNaN(place) ? "" : tiersTooltip(item, tiers[place], item.mods[place]?.tier);
    return [totals && t("Counted in {totals}", { totals }), family].filter(Boolean).join("\n\n");
  }
  function tiersOf({ tier, parts = [] }: TradeRow): number[] {
    const all = tier ? [tier] : parts.flatMap((key) => byKey.get(key)?.tier || []);
    return [...new Set(all)].sort((a, b) => a - b);
  }
  /** On other items the numbers do: only of a unique is it known what each copy has. */
  function roll({ flag, range, value, negative }: TradeRow, { min = value }: RowPick): AskedStat["roll"] {
    if (!unique || flag || !range || range[0] === range[1] || (value <= 0 && !negative)) return undefined;
    return { low: Math.min(range[0], value, min), high: Math.max(range[1], value) };
  }

  return ({ row, place, why, nested }: StatLine & { nested: boolean }, pick: RowPick): AskedStat => ({
    key: row.key, pick, nested, group: row.group, flag: !!row.flag,
    label: SUMS.includes(row.group) ? t(row.label) : row.label,
    value: SUMS.includes(row.group) ? oneDecimal(row.value) : undefined,
    tag: unique && row.group !== "implicit" && row.group !== "rune" ? undefined : TAGS[row.group],
    tiers: tiersOf(row), why: place === "hidden" ? why : undefined, hint: hint(row),
    now: row.note === "Q20" ? Math.round((row.now ?? 0) * 10) / 10 : undefined,
    roll: roll(row, pick), step: Math.abs(row.value) < 10 ? 0.1 : 1,
  });
}
