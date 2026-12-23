// What the price check asks the trade site: an item's stats and what else the search is kept to, as the user has it now.

import { computed, reactive, watch } from "vue";
import { modData } from "../data/mod-data";
import type { CopiedItem } from "../item/item";
import { uniques } from "../market/uniques";
import type { SaleType } from "../options/settings";
import { withPriceCurrency } from "./offers";
import { freeAffixes, noFilters, possibleUniques, withFilters, type PriceFilters } from "./price-check";
import { BEST_ITEM_LEVEL, needsOwnBase, normalSockets, statLines } from "./price-stats";
import { DEFAULT_TRADE_OPTIONS, itemRarity, startRarity, type SearchRarity, type TradeOptions } from "./search-options";
import { presetPicks, rowPick, tradeQuery, type Picks, type Preset } from "./trade-query";
import { tradeRows } from "./trade-rows";

const say = (text: string) => text;
/** A number the search can be kept to. It is there to be seen before it counts. */
export interface Level { on: boolean; value: number }
export type LimitId = "minQuality" | "minSockets" | "freePrefixes" | "freeSuffixes";
/** `own`: what the item has. */
export interface Limit { id: LimitId; label: string; own: number }

/** Anyone can bring an item to this quality. */
const FREE_QUALITY = 20;
/** Under this share of the item's values, what is found isn't like it any more. */
const LOWEST_SHARE = 50;
const SHARE_STEP = 15;

export type PriceQuestion = ReturnType<typeof usePriceQuestion>;
export function usePriceQuestion(props: Readonly<{ item: CopiedItem; options?: Partial<TradeOptions>; league: string }>) {
  const options = computed<TradeOptions>(() => ({ ...DEFAULT_TRADE_OPTIONS, ...props.options }));
  const found = computed(() => tradeRows(props.item, modData));

  const asked = reactive({
    preset: "similar" as Preset,
    picks: {} as Picks,
    /** The ticks stay, and don't count. */
    withoutStats: false,
    /** How much of the item's values, in %. */
    share: DEFAULT_TRADE_OPTIONS.minPercent,
    sameBase: false,
    rarity: "any" as SearchRarity,
    itemLevel: { on: false, value: 1 } as Level,
    usableAt: { on: false, value: 1 } as Level,
    saleType: DEFAULT_TRADE_OPTIONS.saleType as SaleType,
    /** What the seller wants. "": anything. */
    currency: "",
    filters: noFilters() as PriceFilters,
    /** Which unique an unidentified one is taken for. */
    unique: "",
  });

  // ---- What the item is

  /** Any of its kind can be compared to it: the base is a choice. */
  const anyBase = computed(() => !found.value.unique && found.value.resolved && !!found.value.category && !needsOwnBase(found.value));
  const isPlain = computed(() => props.item.rarity === "Normal");
  /** It is worth something as itself, and as a base: two searches. */
  const twoWays = computed(() => anyBase.value && !isPlain.value && !props.item.unidentified);
  const candidates = computed(() => possibleUniques(props.item, found.value.base, uniques.snapshot, props.league));
  const undecided = computed(() => asked.unique === "" && candidates.value.length > 1);
  /** The item, named once it is known which unique it is. */
  const named = computed<CopiedItem>(() => (asked.unique ? { ...props.item, name: asked.unique } : props.item));

  // ---- From the start

  function start(preset: Preset) {
    const { item } = props;
    const toCraft = preset === "base";
    Object.assign(asked, {
      preset, withoutStats: false, share: options.value.minPercent,
      picks: presetPicks(found.value, preset, options.value),
      sameBase: toCraft || options.value.sameBase,
      // A Magic base sells to who wants to craft from there; a Rare one is no base any more, whatever it is.
      rarity: toCraft && item.rarity !== "Rare" ? itemRarity(item) : startRarity(item, options.value.rarityFilter),
      // To craft on, its level counts, up to where it can have everything.
      itemLevel: { on: toCraft && anyBase.value && !!item.itemLevel, value: Math.min(item.itemLevel ?? 1, toCraft ? BEST_ITEM_LEVEL : Infinity) },
    });
    // With more sockets than its kind has, it is bought for them.
    const sockets = item.augmentSockets ?? 0;
    const exceptional = !item.gem && !found.value.unique && sockets > normalSockets(found.value.category);
    asked.filters.minSockets = exceptional ? sockets : undefined;
  }
  watch(found, () => {
    const only = candidates.value.length === 1 ? candidates.value[0]!.name : "";
    Object.assign(asked, {
      usableAt: { on: false, value: props.item.requiredLevel ?? 1 }, saleType: options.value.saleType, filters: noFilters(), unique: only,
    });
    start(isPlain.value && anyBase.value ? "base" : "similar");
  }, { immediate: true });

  // ---- Changes

  const count = computed(() => found.value.rows.filter(({ key }) => asked.picks[key]?.checked).length);
  function tick(key: string) {
    asked.picks[key] = { ...asked.picks[key], checked: !asked.picks[key]?.checked };
  }
  /** Who writes a number wants it to count. */
  function bound(key: string, end: "min" | "max", value: number | undefined) {
    asked.picks[key] = { ...asked.picks[key], checked: true, [end]: value };
  }

  const canAskLess = computed(() => count.value > 0 && !asked.withoutStats && asked.share > LOWEST_SHARE);
  function askLess() {
    asked.share = Math.max(LOWEST_SHARE, asked.share - SHARE_STEP);
    for (const row of found.value.rows) {
      if (asked.picks[row.key]?.checked) asked.picks[row.key] = rowPick(row, true, asked.share, found.value.unique);
    }
  }

  /** `all`: with those that rarely matter. */
  function limits(all: boolean): Limit[] {
    if (props.item.gem) return [];
    const { quality = 0, augmentSockets = 0 } = props.item;
    const { prefixes, suffixes } = freeAffixes(props.item);
    const known: (Limit & { rare?: boolean })[] = [
      { id: "minQuality", label: say("Quality"), own: quality > FREE_QUALITY ? quality : 0 },
      { id: "minSockets", label: say("Sockets"), own: augmentSockets },
      { id: "freePrefixes", label: say("Free prefixes"), own: prefixes, rare: true },
      { id: "freeSuffixes", label: say("Free suffixes"), own: suffixes, rare: true },
    ];
    return known.filter(({ id, own, rare }) => own > 0 && (all || !rare || asked.filters[id] !== undefined));
  }

  // ---- In the site's words

  function query(): object {
    const { itemLevel, usableAt, saleType, sameBase, rarity } = asked;
    const own: TradeOptions = {
      ...options.value, saleType, sameBase, rarity,
      minItemLevel: itemLevel.on ? itemLevel.value : undefined,
      maxRequiredLevel: usableAt.on ? usableAt.value : undefined,
    };
    const stats = tradeQuery(found.value, asked.withoutStats ? {} : asked.picks, own, named.value);
    return withPriceCurrency(withFilters(stats, asked.filters, props.item), asked.currency);
  }

  return {
    options, found, asked, anyBase, twoWays, candidates, undecided, named, count, canAskLess,
    lines: computed(() => statLines(found.value, options.value)),
    start, tick, bound, askLess, limits, query,
  };
}
