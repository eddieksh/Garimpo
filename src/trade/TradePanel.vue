<script setup lang="ts">
import AppIcon from "../ui/AppIcon.vue";
// Price check in the overlay, on the model of Exiled Exchange 2 (docs/EE2-LICENSE.txt): what is
// searched, a few filters to click, one list of what the item has, then the offers. A change hides
// the offers until the next search, so the prices shown always belong to what is ticked.
import { latestSearch } from "./latest-search";
import { instantBuyoutFromSearch } from "./listing-sale-type";
import { withPriceCurrency, SEARCH_PRICE_CURRENCIES, fetchBoundedBatches, hasListingPrice } from "./listing-currency-filter";
import { isOwnAccount, toListing, type Listing } from "./trade-listing";
import TradeListings from "./TradeListings.vue";
import { gradeColourOf, itemGrades, type ItemRules } from "../item/tier-rules";
import { itemVerdict } from "../item/gear-score";
import { tiersTooltip } from "../item/tiers-tooltip";
import { currentModTiers } from "../item/pools";
import { computed, nextTick, onUnmounted, ref, watch } from "vue";
import { openUrl } from "@tauri-apps/plugin-opener";
import { invoke } from "@tauri-apps/api/core";
import { modData } from "../data/mod-data";
import { classLabel } from "../item/stat-text";
import { t } from "../i18n/i18n";
import { LEAGUE_UNKNOWN } from "../market/league";
import type { CopiedItem } from "../item/item";
import { DEFAULT_TRADE_OPTIONS, SALE_TYPES, type TradeOptions, itemRarity, startRarity, type SearchRarity } from "./search-options";
import { presetPicks, rowPick, tradeQuery, tradeUrl, type Picks, type Preset } from "./trade-query";
import { UNKNOWN_BASE, tradeRows, type TradeRow } from "./trade-rows";
import { BEST_ITEM_LEVEL, needsOwnBase, normalSockets, statLines, type StatLine } from "./price-stats";
import { startFromPriceCheck, type ItemStart } from "./advanced-trade";
import { debugLog } from "../shell/debug";
import { bySeller, freeAffixes, LISTED, looksPriceFixed, noFilters, notedPrice, ownPriceSays, possibleUniques, priceNote, priceRange, withFilters, type PriceFilters } from "./price-check";
import { FEW_LISTINGS, uniqueOf, type Unique } from "../market/unique-prices";
import { uniques } from "../market/uniques";
import { percent, shortPrice, sparkline, tone } from "../market/rows";
import { formatPrice, prices } from "../market/prices";
import type { SaleType } from "../options/settings";
import { currencyName, errorText } from "./listing";

const props = defineProps<{
  item: CopiedItem;
  options?: Partial<TradeOptions>;
  league: string;
  /** Item check rules with points: each listing gets its gear score. */
  rules?: ItemRules;
  /** The item check's rules (its tier marks), for the title bar or border colour. */
  gradeRules?: ItemRules;
  /** The gear score verdicts, for this item's own score (undefined: the score is off). */
  ownLevels?: { min: number | null; max?: number | null; label: string; color?: string; listing?: string }[];
  /** Verdicts the listings are coloured by (undefined: not coloured). */
  scoreLevels?: { min: number | null; max?: number | null; label: string; color?: string; listing?: string }[];
}>();
const emit = defineEmits<{ back: [];
  /** Advanced Crafting, on the same item. */
  craft: [];
  /** Advanced Trading, from this search as it is ticked now. */
  advanced: [start: ItemStart]; layout: []; frame: [colours: { grade?: string; score?: string } | null] }>();

// This item's own gear score and verdict, and its colours for the title bar or border, as in the
// item view.
const ownScore = computed(() => (props.ownLevels && props.gradeRules ? itemVerdict(props.item, modData, props.gradeRules, props.ownLevels) : undefined));
const ownGrade = computed(() => (props.gradeRules ? gradeColourOf(itemGrades(props.item, modData, props.gradeRules)) : undefined));
watch(
  () => ({ grade: ownGrade.value, score: ownScore.value?.verdict?.color }),
  (colours) => emit("frame", colours),
  { immediate: true, deep: true },
);
onUnmounted(() => emit("frame", null));

const opts = computed<TradeOptions>(() => ({ ...DEFAULT_TRADE_OPTIONS, ...props.options }));
const found = computed(() => tradeRows(props.item, modData));
/** This base only, or any item of its kind. */
const sameBase = ref(false);
/** The other choice makes sense: the kind is known, and any of its kind can compare. */
const canChooseBase = computed(() => !found.value.unique && !!found.value.category && found.value.resolved && !needsOwnBase(found.value));
const searchedName = computed(() => {
  if (found.value.unique) return searched.value.name ?? found.value.base;
  if (canChooseBase.value && !sameBase.value) return t("Any: {kind}", { kind: t(classLabel(modData.bases[found.value.base]?.itemClass ?? "") || props.item.itemClass) });
  return found.value.resolved ? found.value.base : t(props.item.itemClass);
});
/** Only items needing at most this item's character level (levelling gear). */
const maxRequiredLevel = ref(false);
const useItemLevel = ref(false);
const itemLevelInput = ref(String(props.item.itemLevel ?? ""));
const minimumItemLevel = computed(() => {
  const n = Number(itemLevelInput.value);
  return useItemLevel.value && Number.isInteger(n) && n >= 1 && n <= 100 ? n : undefined;
});
/** The level searched: the item's at first, changed by the user. */
const levelLimit = ref(props.item.requiredLevel ?? 1);
function setLevelLimit(text: string) {
  const n = Math.round(Number(text));
  if (Number.isFinite(n) && n >= 1) levelLimit.value = Math.min(n, 100);
  maxRequiredLevel.value = true;
}
/** Which listings (Instant Buyout…): the options' at first, changed here for this item only. */
const saleType = ref<SaleType>(opts.value.saleType);
/** The filters under the rows, beside the item's own. */
const filters = ref<PriceFilters>(noFilters());
type Limit = "minQuality" | "minSockets" | "freePrefixes" | "freeSuffixes";
/** The number filters this item can use, each with the item's own value to start from. */
const limits = computed<{ id: Limit; label: string; own: number }[]>(() => {
  if (props.item.gem) return [];
  const free = freeAffixes(props.item);
  const quality = props.item.quality ?? 0;
  return [
    // Up to 20 % anyone can add it: only more is worth asking for.
    { id: "minQuality" as const, label: "Quality", own: quality > 20 ? quality : 0 },
    { id: "minSockets" as const, label: "Sockets", own: props.item.augmentSockets ?? 0 },
    { id: "freePrefixes" as const, label: "Free prefixes", own: showHidden.value || filters.value.freePrefixes ? free.prefixes : 0 },
    { id: "freeSuffixes" as const, label: "Free suffixes", own: showHidden.value || filters.value.freeSuffixes ? free.suffixes : 0 },
  ].filter((l) => l.own > 0);
});
function setLimit(id: Limit, own: number, raw: string) {
  const n = Math.round(Number(raw));
  filters.value[id] = Number.isFinite(n) && n >= 1 ? n : own;
}
const toggleLimit = (id: Limit, own: number) => { filters.value[id] = filters.value[id] === undefined ? own : undefined; };

/** Which items are compared: those that can still be crafted, or Corrupted ones too. */
const stateText = computed(() => {
  if (props.item.corrupted) return filters.value.sameState ? "Corrupted only" : "Corrupted or not";
  return filters.value.sameState === false ? "Corrupted or not" : "Not Corrupted";
});
function toggleState() {
  const other = !!props.item.corrupted;
  filters.value.sameState = filters.value.sameState === undefined ? other : undefined;
}

/** An unidentified unique: those its base can be, and the one searched. */
const possible = computed(() => possibleUniques(props.item, found.value.base, uniques.snapshot, props.league));
const chosen = ref("");
/** The item as searched: named, once its unique is chosen. */
const searched = computed(() => (chosen.value ? { ...props.item, name: chosen.value } : props.item));
/** Which unique it is isn't known yet: the cheapest of all of them would tell nothing. */
const unchosen = computed(() => !chosen.value && possible.value.length > 1);
function choose(name: string) {
  chosen.value = name;
  searchPrices();
}
const inUnits = (u: Unique) => inOrbs(u.exalted);
/** The market's price of this unique (poe.ninja), beside what the trade site lists now. */
const market = computed(() =>
  found.value.unique && searched.value.name && uniques.snapshot?.league === props.league ? uniqueOf(uniques.snapshot, searched.value.name, found.value.base) : undefined);

/** The rarity searched: as the options say at first ("any": every rarity but unique). */
const rarity = ref<SearchRarity>(startRarity(props.item, opts.value.rarityFilter));
const preset = ref<Preset>("similar");
const picks = ref<Picks>({});
/** The stats left out of the search, their ticks kept. */
const ignoreStats = ref(false);
const showHidden = ref(false);
const showParts = ref(false);
/** The share of the item's values searched now, lowered by "Accept lower values". */
const share = ref(90);
/** An item without modifiers is only its base. */
const isPlain = computed(() => props.item.rarity === "Normal");
const canChooseTab = computed(() => canChooseBase.value && !isPlain.value && !props.item.unidentified);

function apply(p: Preset) {
  preset.value = p;
  const base = p === "base";
  ignoreStats.value = false;
  share.value = opts.value.minPercent;
  sameBase.value = base || opts.value.sameBase;
  // For crafting: what can still roll on it matters, up to the level where everything can.
  useItemLevel.value = base && !!props.item.itemLevel && canChooseBase.value;
  itemLevelInput.value = String(base && props.item.itemLevel ? Math.min(props.item.itemLevel, BEST_ITEM_LEVEL) : (props.item.itemLevel ?? ""));
  rarity.value = base && props.item.rarity !== "Rare" ? itemRarity(props.item) : startRarity(props.item, opts.value.rarityFilter);
  // More sockets than usual: an exceptional item, sold as such.
  const sockets = props.item.augmentSockets ?? 0;
  filters.value.minSockets = !found.value.unique && !props.item.gem && sockets > normalSockets(found.value.category) ? sockets : undefined;
  picks.value = presetPicks(found.value, p, opts.value);
}
/** A tab: shows its search, and its prices at once. */
function openTab(p: Preset) {
  apply(p);
  searchPrices();
}
// A new item: back to the options' defaults.
watch(
  found,
  () => {
    maxRequiredLevel.value = false;
    levelLimit.value = props.item.requiredLevel ?? 1;
    saleType.value = opts.value.saleType;
    filters.value = noFilters();
    showHidden.value = showParts.value = false;
    chosen.value = possible.value.length === 1 ? possible.value[0].name : "";
    apply(isPlain.value && canChooseBase.value ? "base" : "similar");
  },
  { immediate: true },
);
watch([() => Object.entries(picks.value).filter(([, p]) => p.checked).map(([k]) => k).join(), showHidden, showParts, ignoreStats], () => nextTick(() => emit("layout")));

const lines = computed(() => statLines(found.value, opts.value));
const isTicked = (r: TradeRow) => !!picks.value[r.key]?.checked;
/** The list: the rows that count, the hidden ones when asked (or ticked), each total's modifiers under it when asked. */
const listed = computed(() => {
  const out: (StatLine & { under?: boolean })[] = [];
  const parts = lines.value.filter((l) => l.place === "part");
  for (const l of lines.value) {
    if (l.place === "part" || (l.place === "hidden" && !showHidden.value && !isTicked(l.row))) continue;
    out.push(l);
    for (const p of parts) if ((showParts.value || isTicked(p.row)) && p.row.partOf?.[0] === l.row.key) out.push({ ...p, under: true });
  }
  // What is counted in no row shown (a unique's totals…).
  for (const p of parts) if ((showParts.value || isTicked(p.row)) && !out.some((l) => l.row.key === p.row.key)) out.push({ ...p, under: true });
  return out;
});
const hiddenCount = computed(() => lines.value.filter((l) => l.place === "hidden").length);
const partCount = computed(() => lines.value.filter((l) => l.place === "part").length);

const TAGS: Partial<Record<TradeRow["group"], string>> = { implicit: "Implicit", prefix: "Prefix", suffix: "Suffix", rune: "Rune", skill: "Skill", total: "Total" };
const tagOf = (r: TradeRow) => (found.value.unique && r.group !== "implicit" && r.group !== "rune" ? undefined : TAGS[r.group]);

/** A modifier's tier; for a total, a defence or a DPS, the tiers of the modifiers in it (best first). */
function tiersOf(r: TradeRow): number[] {
  if (r.tier) return [r.tier];
  const tiers = (r.parts ?? []).map((k) => found.value.rows.find((x) => x.key === k)?.tier).filter((t): t is number => !!t);
  return [...new Set(tiers)].sort((a, b) => a - b);
}

const labelOf = (r: TradeRow) => found.value.rows.find((x) => x.key === r.key)?.label ?? r.key;
/** "counted in Evasion Rating", for a modifier searched through a total or a defence. */
const countedIn = (r: TradeRow) =>
  r.partOf?.length ? t("Counted in {totals}", { totals: r.partOf.map((k) => t(labelOf({ key: k } as TradeRow))).join(", ") }) : "";
/** Every tier of each of the item's modifiers (as in the item view), for the rows' hover text. */
const modTiers = computed(() => currentModTiers(props.item, modData));
/** A modifier row's hover text: what it's counted in, then every tier of its family. */
function rowTitle(r: TradeRow): string {
  const m = /^m(\d+)l/.exec(r.key);
  const index = m ? Number(m[1]) : -1;
  const tiers = index >= 0 ? tiersTooltip(props.item, modTiers.value[index], props.item.mods[index]?.tier) : "";
  return [countedIn(r), tiers].filter(Boolean).join("\n\n");
}

/** A total or a defence shows its value; a modifier line already has it. */
const isComputed = (r: TradeRow) => r.group === "weapon" || r.group === "defence" || r.group === "total";
const shownValue = (r: TradeRow) => (Number.isInteger(r.value) ? r.value : r.value.toFixed(1));

/** Slider bounds: the tier's roll range, or half the value up to the value. */
function bounds(r: TradeRow): [number, number] | null {
  // A negative roll with its range ("-13(-15--10)%"): a slider too; a "reduced" line: none.
  if (r.flag || (r.value <= 0 && !(r.negative && r.range))) return null;
  const min = picks.value[r.key]?.min ?? r.value;
  if (r.range) return [Math.min(r.range[0], r.value, min), Math.max(r.range[1], r.value)];
  return [Math.min(Math.floor(r.value / 2), min), Math.ceil(r.value)];
}
/** A unique's roll range is worth seeing; elsewhere the numbers are enough. */
const hasSlider = (r: TradeRow) => found.value.unique && !!r.range && r.range[0] !== r.range[1] && !!bounds(r);
const step = (r: TradeRow) => (Math.abs(r.value) < 10 ? 0.1 : 1);

function toggle(r: TradeRow) {
  const p = picks.value[r.key];
  picks.value[r.key] = { ...p, checked: !p.checked };
}
/** The lowest or highest value searched (empty: no bound). Typing one ticks the row. */
function setBound(r: TradeRow, bound: "min" | "max", raw: string) {
  const n = raw.trim() === "" ? undefined : Number(raw.replace(",", "."));
  picks.value[r.key] = { ...picks.value[r.key], [bound]: Number.isFinite(n) ? n : undefined, checked: true };
}

/** How far the slider's handle is, for the coloured part of its bar ("40%"). */
function fill(r: TradeRow): string {
  const b = bounds(r);
  if (!b || b[1] === b[0]) return "100%";
  const v = picks.value[r.key]?.min ?? r.value;
  return `${Math.min(100, Math.max(0, ((v - b[0]) / (b[1] - b[0])) * 100))}%`;
}

const checkedCount = computed(() => found.value.rows.filter((r) => picks.value[r.key]?.checked).length);
const priceCurrency = ref("");

/** Too few like it: the same search, for items a bit worse. */
const FEW_FOUND = 5;
const LOWEST_SHARE = 50;
const canRelax = computed(() => !!results.value && results.value.total < FEW_FOUND && checkedCount.value > 0 && !ignoreStats.value && share.value > LOWEST_SHARE);
function relax() {
  share.value = Math.max(LOWEST_SHARE, share.value - 15);
  const next = { ...picks.value };
  for (const r of found.value.rows) if (next[r.key]?.checked) next[r.key] = rowPick(r, true, share.value, found.value.unique);
  picks.value = next;
  searchPrices();
}

const currentQuery = () =>
  withPriceCurrency(withFilters(tradeQuery(found.value, ignoreStats.value ? {} : picks.value, { ...opts.value, saleType: saleType.value, sameBase: sameBase.value, rarity: rarity.value, minItemLevel: minimumItemLevel.value, maxRequiredLevel: maxRequiredLevel.value ? levelLimit.value : undefined }, searched.value), filters.value, props.item), priceCurrency.value);

defineExpose({ search });
/** An item whose base and kind are unknown, or no league yet: says so, and no search is sent. */
function refused(): boolean {
  if (found.value.searchable && props.league) return false;
  priceError.value = t(found.value.searchable ? LEAGUE_UNKNOWN : UNKNOWN_BASE);
  nextTick(() => emit("layout"));
  return true;
}
/** Opens the search on the trade site, in the browser. */
async function search() {
  if (refused()) return;
  const query = currentQuery();
  debugLog(`price check search in ${props.league}: ${JSON.stringify(query)}`);
  await openUrl(tradeUrl(query, props.league));
}

// Prices: the same search, sent from the app (the trade site's public API), cheapest first.
type SearchResults = { id: string; total: number; ids: string[]; fetched: number; listings: Listing[]; query: string; currency: string; unpriced:number };
const results = ref<SearchResults | null>(null);
const loading = ref(false);
const priceError = ref("");
/** The search changed since the prices were read: they are put away. */
const stale = computed(() => !!results.value && results.value.query !== JSON.stringify(currentQuery()));
watch(stale, () => nextTick(() => emit("layout")));

/** One line per seller and price, as many as the options ask for. */
const shown = computed(() => bySeller(results.value?.listings ?? []).slice(0, opts.value.listings === 20 ? 20 : 10));
const priceFixed = computed(() => !results.value?.currency && looksPriceFixed(shown.value));
/** What the offers say it costs, in Exalted Orbs. */
const range = computed(() => (priceFixed.value ? undefined : priceRange(shown.value, prices.snapshot?.units ?? {})));
const inOrbs = (exalted: number) => {
  const { divine, exalted: one } = prices.snapshot?.units ?? {};
  return shortPrice(exalted, divine && one ? divine / one : undefined, formatPrice);
};
/** What to write on the item to sell it: like the cheapest offer, or at the typical price. */
const notes = computed(() => {
  const r = range.value;
  if (!r) return [];
  const { divine, exalted } = prices.snapshot?.units ?? {};
  const rate = divine && exalted ? divine / exalted : undefined;
  const list = [
    { label: "Sell fast", note: priceNote(r.low, rate) },
    { label: "Typical price", note: priceNote(r.typical, rate) },
  ].flatMap(({ label, note }) => (note ? [{ label, note }] : []));
  return list.filter((x, i) => list.findIndex((y) => y.note === x.note) === i);
});
const copiedNote = ref("");
async function copyNote(note: string) {
  try {
    await invoke("copy_price_note", { note });
    copiedNote.value = note;
  } catch (e) {
    priceError.value = errorText(e);
  }
}
/** Already for sale: the price on it, and how it stands. */
const ownPrice = computed(() => notedPrice(props.item.note, prices.snapshot?.units ?? {}));

/** The same search, for prices in Exalted or Divine Orbs only. */
function usualCurrencies() {
  priceCurrency.value = "exalted_divine";
  searchPrices();
}

async function fetchMore() {
  const r = results.value;
  if (!r) return;
  const next = r.ids.slice(r.fetched, r.fetched + 10);
  if (!next.length) return;
  loading.value = true;
  try {
    const raw = await invoke<any[]>("trade_fetch", { searchId: r.id, ids: next });
    // Another item's search started meanwhile: this reply is no longer wanted.
    if (results.value !== r) return;
    r.fetched += next.length;
    const candidates=raw.filter(x=>x && !isOwnAccount(x.listing?.account?.name??"", opts.value.account));
    r.unpriced+=candidates.filter(x=>!hasListingPrice(x)).length;
    r.listings.push(
      // The immutable context of this result set, not message presence or live settings.
      ...candidates.filter(hasListingPrice).map((x) => toListing(x, instantBuyoutFromSearch(r.query))),
    );
  } catch (e) {
    if (results.value === r) priceError.value = errorText(e);
  } finally {
    if (results.value === r) loading.value = false;
    nextTick(() => emit("layout"));
  }
}

/** Counts the searches: a newer one (another item) makes the replies of older ones obsolete. */
const runSearch = latestSearch();
async function searchPrices() {
  if (refused()) return;
  const query = currentQuery();
  const currency = priceCurrency.value;
  await runSearch(
    () => invoke<{ id: string; total: number; result: string[] }>("trade_search", { league: props.league, query }),
    async (r) => {
    results.value = { id: r.id, total: r.total, ids: r.result ?? [], fetched: 0, listings: [], query: JSON.stringify(query),currency,unpriced:0 };
    // The reactive copy, the one results.value gives back: compared below.
    const res = results.value;
    // The listings chosen in the options: 10 a request.
    const wanted = opts.value.listings === 20 ? 20 : 10;
    // Own listings may take room; reuse the existing three-batch ceiling.
    await fetchBoundedBatches(()=>results.value===res && bySeller(res.listings).length<wanted && res.fetched<res.ids.length && !priceError.value,fetchMore);
    },
    { loading: (value) => { loading.value = value; }, error: (error) => { priceError.value = error ? errorText(error) : ""; } },
  );
  nextTick(() => emit("layout"));
}
// Each new item: its prices searched once, right away (two requests).
onUnmounted(() => { runSearch.invalidate(); results.value = null; });
watch([found, () => props.league], () => {
  runSearch.invalidate();
  loading.value = false;
  results.value = null;
  if (!unchosen.value) searchPrices();
}, { immediate: true });
// The uniques' prices came after the item: the only one possible is chosen by itself.
watch(possible, (now) => {
  if (!chosen.value && now.length === 1) choose(now[0].name);
  nextTick(() => emit("layout"));
});

</script>

<template>
  <section class="trade">
    <header class="head item-head">
      <h2>{{ searched.name ?? item.baseType }}</h2>
      <p v-if="market" class="market">
        <span>{{ t("Market price") }}</span> <b>≈ {{ inUnits(market) }}</b>
        <svg v-if="sparkline(market.days)" :class="tone(market.change)" viewBox="0 0 60 20" width="60" height="20" aria-hidden="true"><path :d="sparkline(market.days)" /></svg>
        <span :class="tone(market.change)" :title="t('Last 7 days')">{{ percent(market.change) }}</span>
        <span class="few" :class="{ warn: market.listings < FEW_LISTINGS }">{{ t("{n} on sale", { n: market.listings }) }}</span>
      </p>
    </header>

    <section v-if="possible.length" class="possible">
      <p>{{ t("Unidentified: which unique is it?") }}</p>
      <button v-for="u in possible" :key="u.name" type="button" :class="{ active: chosen === u.name }" @click="choose(u.name)">
        {{ u.name }} <b>{{ inUnits(u) }}</b>
      </button>
    </section>

    <!-- What is searched: this base or any of its kind, Corrupted or not. -->
    <div v-if="!item.gem" class="name-bar">
      <button v-if="canChooseBase" type="button" class="what" :class="{ exact: sameBase }" :title="t('Click to search this base only, or any item of its kind')" @click="sameBase = !sameBase">{{ searchedName }}</button>
      <span v-else class="what">{{ searchedName }}</span>
      <button type="button" class="state" :class="{ corrupted: item.corrupted }" :title="t('Click to change')" @click="toggleState">{{ t(stateText) }}</button>
    </div>

    <div class="chips">
      <span v-if="!item.gem && !found.unique && item.itemLevel" class="chip" :class="{ on: useItemLevel }">
        <button type="button" @click="useItemLevel = !useItemLevel">{{ t("Item level") }}</button>
        <input :value="itemLevelInput" type="number" min="1" max="100" step="1" :aria-label="t('Item level minimum')" @change="itemLevelInput = ($event.target as HTMLInputElement).value; useItemLevel = true" />
      </span>
      <span v-if="item.requiredLevel && (item.itemLevel ?? 100) <= 75" class="chip" :class="{ on: maxRequiredLevel }" :title="t('Only items your character can use at the same level: for levelling gear.')">
        <button type="button" @click="maxRequiredLevel = !maxRequiredLevel">{{ t("Usable at level") }}</button>
        <input type="number" min="1" max="100" :value="levelLimit" :aria-label="t('Usable at level')" @change="setLevelLimit(($event.target as HTMLInputElement).value)" />
      </span>
      <span v-for="l in limits" :key="l.id" class="chip" :class="{ on: filters[l.id] !== undefined }">
        <button type="button" @click="toggleLimit(l.id, l.own)">{{ t(l.label) }}</button>
        <input type="number" min="1" :value="filters[l.id] ?? l.own" :aria-label="t(l.label)" @change="setLimit(l.id, l.own, ($event.target as HTMLInputElement).value)" />
      </span>
      <button v-if="!found.unique && itemRarity(item) !== 'any' && (item.rarity !== 'Rare' || rarity !== 'any')" type="button" class="chip" :class="{ on: rarity !== 'any' }" @click="rarity = rarity === 'any' ? itemRarity(item) : 'any'">{{ t("Only {rarity} items", { rarity: t(item.rarity) }) }}</button>
      <button v-if="found.rows.length" type="button" class="chip" :class="{ on: checkedCount && !ignoreStats }" :title="t('Click to search without the stats, then with them again')" @click="ignoreStats = !ignoreStats">
        {{ ignoreStats ? t("Stats ignored") : t("{n} of {total} stats", { n: checkedCount, total: listed.filter((l) => !l.under).length }) }}
      </button>
    </div>

    <div v-if="canChooseTab" class="tabs" role="tablist">
      <button type="button" role="tab" :aria-selected="preset === 'similar'" :class="{ active: preset === 'similar' }" :title="t('Items worth about the same as this one')" @click="openTab('similar')">{{ t("Similar item") }}</button>
      <button type="button" role="tab" :aria-selected="preset === 'base'" :class="{ active: preset === 'base' }" :title="t('This base alone, to craft on')" @click="openTab('base')">{{ t("Base for crafting") }}</button>
    </div>

    <div v-if="listed.length" class="stats" :class="{ ignored: ignoreStats }">
      <div v-for="{ row: r, place, why, under } in listed" :key="r.key" class="stat" :class="{ on: isTicked(r), under }">
        <label class="line" :title="rowTitle(r)">
          <input type="checkbox" :checked="isTicked(r)" @change="toggle(r)" />
          <span class="text">
            <template v-if="isComputed(r)">{{ t(r.label) }}: <strong>{{ shownValue(r) }}</strong></template>
            <template v-else>{{ r.label }}</template>
          </span>
          <span
            v-if="r.note === 'Q20'"
            class="q20"
            :title="t('Searched at 20% quality, as the trade site counts it. The item has less quality: {now} now.', { now: Math.round((r.now ?? 0) * 10) / 10 })"
          >Q 20%</span>
          <span v-if="!r.flag" class="bounds">
            <input type="number" :step="step(r)" :value="picks[r.key]?.min" :placeholder="t('min')" :title="t('Lowest value searched')" @change="setBound(r, 'min', ($event.target as HTMLInputElement).value)" @click.stop />
            <input type="number" :step="step(r)" :value="picks[r.key]?.max" :placeholder="t('max')" :title="t('Highest value searched')" @change="setBound(r, 'max', ($event.target as HTMLInputElement).value)" @click.stop />
          </span>
        </label>
        <div class="under-line">
          <span v-if="tagOf(r)" class="tag" :class="r.group">{{ t(tagOf(r)!) }}</span>
          <span v-for="tier in tiersOf(r)" :key="tier" class="tier" :class="{ best: tier === 1, good: tier === 2 }">T{{ tier }}</span>
          <span v-if="place === 'hidden' && why" class="why">{{ t(why) }}</span>
          <input
            v-if="hasSlider(r)"
            class="slider"
            type="range"
            :min="bounds(r)![0]"
            :max="bounds(r)![1]"
            :step="step(r)"
            :value="picks[r.key]?.min"
            :style="{ '--fill': fill(r) }"
            :title="`${bounds(r)![0]} – ${bounds(r)![1]}`"
            @input="setBound(r, 'min', ($event.target as HTMLInputElement).value)"
          />
        </div>
      </div>
    </div>
    <div v-if="hiddenCount || partCount" class="switches">
      <label v-if="hiddenCount" :title="t('Stats that rarely change the price')"><input v-model="showHidden" type="checkbox" /> {{ t("Hidden ({n})", { n: hiddenCount }) }}</label>
      <label v-if="partCount" :title="t('The modifiers already counted in the rows above')"><input v-model="showParts" type="checkbox" /> {{ t("Modifiers ({n})", { n: partCount }) }}</label>
    </div>
    <p v-if="found.unknown.length" class="unknown">{{ t("Not on the trade site:") }} {{ found.unknown.join(" · ") }}</p>

    <!-- Which offers: a change searches again. -->
    <div class="offers-of">
      <select v-model="saleType" :aria-label="t('Sale type')" :title="t('Sale type')" @change="searchPrices">
        <option v-for="s in SALE_TYPES" :key="s.id" :value="s.id">{{ t(s.label) }}</option>
      </select>
      <select v-model="filters.listed" :aria-label="t('Listed within')" :title="t('Listed within')" @change="searchPrices">
        <option v-for="l in LISTED" :key="l.id" :value="l.id">{{ t(l.label) }}</option>
      </select>
      <select v-model="priceCurrency" :aria-label="t('Payment currency')" :title="t('Payment currency')" @change="searchPrices">
        <option value="">{{ t("Any currency") }}</option>
        <option v-for="id in SEARCH_PRICE_CURRENCIES" :key="id" :value="id">{{ id === "exalted_divine" ? t("Exalted or Divine") : currencyName(id) }}</option>
      </select>
    </div>

    <div class="actions">
      <button v-if="!results || stale || loading" type="button" class="primary" :disabled="loading" @click="searchPrices">{{ loading ? t("Searching…") : t("Search") }}</button>
      <span v-else class="matched">{{ t("{n} found", { n: results.total.toLocaleString() }) }}</span>
      <button type="button" class="site" :title="t('Search on the trade site (opens your browser)')" @click="search">{{ t("Trade site") }} <AppIcon name="external-link" /></button>
    </div>

    <p v-if="priceError" class="error">{{ priceError }}</p>
    <section v-if="results && !stale" class="prices">
      <p v-if="range" class="range">
        <span>{{ t("From") }} <b>{{ inOrbs(range.low) }}</b></span>
        <span class="typical" :title="t('The middle of the {n} cheapest offers', { n: range.of })">{{ t("Typical price") }} <b>≈ {{ inOrbs(range.typical) }}</b></span>
      </p>
      <p v-if="range && ownPrice" class="own-price">{{ t("Your price: {price}", { price: inOrbs(ownPrice) }) }} · <b>{{ t(ownPriceSays(ownPrice, range)) }}</b></p>
      <p v-if="notes.length" class="sell">
        <button v-for="n in notes" :key="n.note" type="button" :title="t('Copies the note, to paste as the price of the item in your stash')" @click="copyNote(n.note)">{{ t(n.label) }} <code>{{ copiedNote === n.note ? t("Copied") : n.note }}</code></button>
      </p>
      <p v-if="canRelax" class="fixed few-found">
        {{ t(results.total ? "Few items like this one on sale: this price is a guess." : "No item like this one on sale.") }}
        <button type="button" :disabled="loading" @click="relax">{{ t("Accept lower values") }}</button>
      </p>
      <p v-if="priceFixed" class="fixed">
        {{ t("Most of these prices are in odd currencies: they may be bait, not the real price.") }}
        <button type="button" @click="usualCurrencies">{{ t("Exalted or Divine only") }}</button>
      </p>
      <TradeListings
        v-if="shown.length"
        titled
        :listings="shown"
        :show-level="!found.unique"
        :league="league"
        :query="currentQuery"
        :rules="rules"
        :item-class="item.itemClass"
        :score-levels="scoreLevels"
        @layout="emit('layout')"
        @error="(text) => (priceError = text)"
      />
    </section>

    <footer class="also">
      <button type="button" class="craft-open" :title="t('Every crafting method, simulated on this item.')" @click="emit('craft')"><AppIcon name="hammer" /> {{ t("Advanced Crafting") }}</button>
      <button type="button" class="craft-open trading-open" :title="t('Every filter of the trade site, from this search.')" @click="emit('advanced', startFromPriceCheck(item, found, picks, currentQuery()))"><AppIcon name="search" /> {{ t("Advanced Trading") }}</button>
      <button type="button" @click="emit('back')">{{ t("Back to the mods") }}</button>
    </footer>
  </section>
</template>

<style scoped>
.trade { display: flex; flex-direction: column; gap: 0.4rem; }
/* The overlay's buttons are over the right of it. */
.head { min-height: 1.95rem; }
.head h2 { margin: 0; font-size: 1.1em; color: #ffcf70; }
button { font: inherit; cursor: pointer; }
.name-bar { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; background: #0f1b1e; border-radius: 4px; }
.name-bar .what, .name-bar .state { background: none; border: 1px solid transparent; border-radius: 4px; padding: 0.2rem 0.6rem; color: #eaf0ea; font-size: 0.9em; }
.name-bar .what { font-weight: 600; text-align: left; }
.name-bar button.what:hover, .name-bar .state:hover, .name-bar .what.exact { border-color: #5d7a80; }
.name-bar .state { color: #84989a; }
.name-bar .state.corrupted { color: #ff8a7a; }
.chips { display: flex; flex-wrap: wrap; gap: 0.3rem; }
.chip { display: inline-flex; align-items: center; background: #0f1b1e; color: #9db0b0; border: 1px solid #0f1b1e; border-radius: 4px; padding: 0.1rem 0.5rem; font-size: 0.82em; line-height: 1.5; }
.chip.on { border-color: #6fd08c; color: #eaf0ea; }
.chip button { background: none; border: 0; padding: 0; color: inherit; }
.chip input { width: 2.4em; margin-left: 0.35rem; background: transparent; color: #eaf0ea; border: 0; border-bottom: 1px solid #2b3d42; font: inherit; text-align: center; padding: 0; }
input[type="number"] { appearance: textfield; -moz-appearance: textfield; }
input[type="number"]::-webkit-inner-spin-button { display: none; }
.tabs { display: flex; gap: 0.2rem; border-bottom: 1px solid #2b3d42; }
.tabs button { background: none; border: 0; border-bottom: 2px solid transparent; color: #84989a; padding: 0.2rem 0.7rem; font-size: 0.88em; }
.tabs button.active { color: #6fd08c; border-bottom-color: #6fd08c; font-weight: 600; }
.stats.ignored { opacity: 0.4; }
.stat { padding: 0.3rem 0.1rem; border-bottom: 1px solid #22353a; }
.stat.under { padding-left: 1.4rem; }
.line { display: flex; align-items: center; gap: 0.45rem; cursor: pointer; }
.line > input { accent-color: #6fd08c; margin: 0; }
.text { flex: 1; min-width: 0; color: #9db0b0; font-size: 0.92em; line-height: 1.3; }
.text::first-letter { text-transform: uppercase; }
.on .text { color: #eaf0ea; }
.text strong { color: inherit; }
.q20 { color: #9db0b0; border: 1px solid #2b3d42; border-radius: 3px; padding: 0 0.35rem; font-size: 0.75em; white-space: nowrap; cursor: help; }
.bounds { display: inline-flex; gap: 1px; }
.bounds input { width: 3.1rem; background: #0f1b1e; color: #c0cdca; border: 1px solid #0f1b1e; padding: 0.1rem 0.2rem; font: inherit; font-size: 0.88em; text-align: center; }
.bounds input:first-child { border-radius: 4px 0 0 4px; }
.bounds input:last-child { border-radius: 0 4px 4px 0; }
.bounds input:focus { border-color: #6fd08c; outline: none; }
.bounds input::placeholder { color: #4c6269; }
.on .bounds input { color: #fff; }
.under-line { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem; margin-left: 1.45rem; font-size: 0.72em; line-height: 1.4; }
.tag { color: #6d8e97; }
.tag.total { background: #2b3d42; color: #c0cdca; border-radius: 3px; padding: 0 0.3rem; }
.tag.rune { background: #2a5f8a; color: #dcecff; border-radius: 3px; padding: 0 0.3rem; }
.tier { color: #84989a; border: 1px solid #2b3d42; border-radius: 3px; padding: 0 0.3rem; }
.tier.good { color: #f2b84b; border-color: #8a6a2a; }
.tier.best { background: #f2b84b; border-color: #f2b84b; color: #14201f; font-weight: 700; }
.why { color: #84989a; font-style: italic; }
/* A unique's roll range, filled up to the lowest value searched, in the user's colour (Options → Overlay). */
.slider { --bar: var(--price-bars, #4f8f7b); -webkit-appearance: none; appearance: none; width: 11rem; height: 0.8rem; margin: 0 0 0 auto; background: transparent; cursor: pointer; }
.slider::-webkit-slider-runnable-track { height: 4px; border-radius: 2px; background: linear-gradient(to right, #2b3d42 var(--fill, 0%), var(--bar) var(--fill, 0%)); }
.slider::-webkit-slider-thumb { -webkit-appearance: none; width: 10px; height: 10px; margin-top: -3px; border-radius: 50%; background: var(--bar); border: 1px solid #142124; }
.switches { display: flex; gap: 1.1rem; font-size: 0.82em; color: #9db0b0; }
.switches label { display: inline-flex; align-items: center; gap: 0.3rem; cursor: pointer; }
.switches input { accent-color: #6fd08c; margin: 0; }
.unknown { color: #84989a; font-size: 0.75em; margin: 0; }
.offers-of { display: flex; gap: 0.3rem; }
.offers-of select { flex: 1; min-width: 0; background: #0f1b1e; color: #c0cdca; border: 1px solid #2b3d42; border-radius: 4px; padding: 0.15rem 0.2rem; font: inherit; font-size: 0.8em; }
.actions { display: flex; align-items: center; gap: 0.5rem; }
.actions .primary { flex: 1; background: #1d4034; color: #6fd08c; border: 1px solid #6fd08c; border-radius: 4px; padding: 0.35rem; font-weight: 700; }
.actions .primary:disabled { opacity: 0.7; cursor: progress; }
.actions .matched { flex: 1; color: #c0cdca; font-size: 0.9em; }
.actions .site, .also button, .possible button, .fixed button { background: #17262a; color: #c0cdca; border: 1px solid #2b3d42; border-radius: 4px; padding: 0.2rem 0.6rem; font-size: 0.85em; }
.actions .site:hover, .also button:hover, .possible button:hover, .fixed button:hover, button:focus-visible { border-color: #f2b84b; }
.error { margin: 0; color: #ff8a7a; font-size: 0.85em; }
.range { display: flex; gap: 0.4rem; margin: 0 0 0.35rem; }
.range span { flex: 1; background: #0f1b1e; border-radius: 4px; padding: 0.3rem 0.6rem; color: #9db0b0; font-size: 0.82em; }
.range b { display: block; color: #eaf0ea; font-size: 1.35em; }
.range .typical b { color: #ffcf70; }
.own-price { margin: 0 0 0.35rem; color: #9db0b0; font-size: 0.88em; }
.own-price b { color: #eaf0ea; font-weight: 600; }
.sell { display: flex; gap: 0.4rem; margin: 0 0 0.35rem; }
.sell button { flex: 1; background: #17262a; color: #9db0b0; border: 1px solid #2b3d42; border-radius: 4px; padding: 0.2rem 0.6rem; font-size: 0.82em; text-align: left; }
.sell button:hover { border-color: #6d8e97; }
.sell code { color: #eaf0ea; font-size: 1.05em; }
.market { display: flex; flex-wrap: wrap; align-items: center; gap: 0.2rem 0.6rem; margin: 0.15rem 0 0; color: #9db0b0; font-size: 0.9em; }
.market b { color: #eaf0ea; }
.market svg path { fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linejoin: round; }
.market .good { color: #6fd08c; }
.market .bad { color: #ff8a7a; }
.market .few.warn, .fixed { color: #f2b84b; }
.possible { display: flex; flex-wrap: wrap; gap: 0.3rem; }
.possible p { flex-basis: 100%; margin: 0; color: #c0cdca; font-size: 0.9em; }
.possible button b { color: #ffcf70; }
.possible button.active { border-color: #6fd08c; color: #6fd08c; }
.fixed { margin: 0 0 0.35rem; font-size: 0.85em; line-height: 1.5; }
.also { display: flex; flex-wrap: wrap; gap: 0.3rem; margin-top: 0.3rem; padding-top: 0.4rem; border-top: 1px solid #2b3d42; }
.also button:last-child { margin-left: auto; }
</style>
