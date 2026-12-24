<script setup lang="ts">
// The overlay over the game: the item that was copied, and what is known of it. There may be several of
// these windows, pinned ones staying where they are: each event says which of them it is for.
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { openUrl } from "@tauri-apps/plugin-opener";
import CraftingView from "../craft/CraftingView.vue";
import { exchangeLabels } from "../craft/exchange-labels";
import { modData } from "../data/mod-data";
import { labelScreen } from "../ground/label-screen";
import type { Label } from "../ground/labels";
import type { ScreenLine } from "../ground/lines";
import { canHaveModifiers } from "../ground/readable-modifiers";
import ScreenReadView from "../ground/ScreenReadView.vue";
import { applyLanguage, t } from "../i18n/i18n";
import { scoreSkipped } from "../item/gear-score";
import { readItem, type CopiedItem } from "../item/item";
import ItemView from "../item/ItemView.vue";
import { isMapItem } from "../maps/map-check";
import MapCheckView from "../maps/MapCheckView.vue";
import { createMarketPrices } from "../market/base-prices";
import { followLeague, LEAGUE_UNKNOWN } from "../market/league";
import { exchangeUrl, marketName } from "../market/exchange";
import MarketView from "../market/MarketView.vue";
import { prices, refreshPrices } from "../market/prices";
import { refreshUniques, uniques } from "../market/uniques";
import { changesBetween } from "../options/changes";
import { profileRules, saveProfileRules } from "../options/profiles";
import { applyStrikeRemoved, applyTextColors, getSettings, saveSettings, type MapCheck, type Settings } from "../options/settings";
import { debugLog, debugState, watchDebugState } from "../shell/debug";
import type { ItemCopyEvent } from "../shell/events";
import AdvancedTrading from "../trade/AdvancedTrading.vue";
import { canPriceCheck, tradeSearch, tradeUrl } from "../trade/trade-query";
import { UNKNOWN_BASE } from "../trade/trade-rows";
import TradePanel from "../trade/TradePanel.vue";
import { colourOf, lastToSpeak, type ItemColours } from "./colours";
import OverlayButtons from "./OverlayButtons.vue";
import { afterCopy, isEmpty, NOTHING, toggled, type Over, type Shown, type Side, type Sides } from "./shown";
import { useTyping } from "./typing";
import { useOverlayWindow, type Edge } from "./window";

/** Two columns of currencies, and the space before them, at the usual size. */
const CURRENCY_BAR = 90;
const TEXT_SIZE = 15;
const EDGES: Edge[] = ["North", "South", "East", "West", "NorthEast", "NorthWest", "SouthEast", "SouthWest"];

const settings = ref<Settings | null>(null);
const options = computed(() => settings.value?.itemCheck);
const change = async (changes: Parameters<typeof saveSettings>[0]) => { settings.value = await saveSettings(changes); };

// ---- What is shown

const shown = shallowRef<Shown>(NOTHING);
const item = computed(() => shown.value.item);
const over = computed(() => shown.value.over);
/** Known by name alone: a currency, an essence… */
const goods = (one: CopiedItem) => marketName(one, modData, prices.snapshot?.values);
const sidesOf = (one: CopiedItem | null): Sides => ({
  map: !!one && isMapItem(one) && settings.value?.mapCheck?.enabled !== false,
  price: !!one && (canPriceCheck(one) || goods(one) !== undefined),
});
const sides = computed(() => sidesOf(item.value));
const goodsName = computed(() => (item.value ? goods(item.value) : undefined));
/** Bare: neither its price nor anything over it. */
const itemAlone = computed(() => !!item.value && !over.value && shown.value.side !== "price");
/** What a read of the screen is about: the item shown or, if it is a currency, the one before it. */
const lastWithModifiers = shallowRef<CopiedItem | null>(null);
watch(item, (now) => { if (now && canHaveModifiers(now, modData)) lastWithModifiers.value = now; });

/** Shown another way: a window the user has pinned, even once, stays where it is, and as wide. */
async function show(next: Shown) {
  shown.value = next;
  await nextTick();
  if (isEmpty(next)) return overlay.close();
  return overlay.visible.value && overlay.taken.value ? overlay.refit() : overlay.open();
}
/** A shortcut brought it: where the mouse is, unless it is pinned. */
function bring(next: Shown) {
  shown.value = next;
  return overlay.open();
}
const showOver = (next: Over | null) => show({ ...shown.value, over: next, problem: next ? "" : shown.value.problem });
const showSide = (side: Side) => show({ ...shown.value, side, over: null });

// ---- The window

const panel = useTemplateRef<HTMLElement>("panel");
const withBar = computed(() => itemAlone.value && !goodsName.value && shown.value.side === "item" && settings.value?.overlay.currencyBar !== false);
const overlay = useOverlayWindow({
  panel,
  extra: () => (withBar.value ? CURRENCY_BAR : 0),
  columns: () => {
    if (settings.value?.overlay.twoColumns === false) return "one";
    if (over.value && over.value.what !== "read") return "two";
    return shown.value.side === "price" ? "one" : "tall";
  },
  scale: () => settings.value?.overlay.scale ?? 1,
  saveScale: (scale) => change({ overlay: { scale } }),
  session: () => (over.value?.what === "read" ? over.value.session : undefined),
});
const { columns, pinned, taken, moving } = overlay;
useTyping(() => { if (!pinned.value) overlay.close(); });

const colours = ref<ItemColours>({});
const colour = lastToSpeak((now) => { colours.value = now; });
const buttonsRoom = ref(0);
const looks = computed(() => {
  const opacity = settings.value?.overlay.opacity ?? 0.95;
  const [title, border] = [colourOf("title", colours.value, options.value), colourOf("border", colours.value, options.value)];
  return {
    width: taken.value ? "100vw" : `${overlay.width()}px`,
    height: taken.value ? "100vh" : undefined,
    fontSize: `${TEXT_SIZE * overlay.zoom.value}px`,
    background: `rgba(13, 24, 27, ${opacity})`,
    // Behind the item's name, which stays while the rest goes under it: hardly seen through.
    "--title": title ? `color-mix(in srgb, ${title} 32%, rgb(13, 24, 27))` : `rgba(13, 24, 27, ${Math.max(opacity, 0.97)})`,
    "--buttons": `${buttonsRoom.value}px`,
    ...(border && { borderColor: border, boxShadow: `inset 0 0 0 1px ${border}` }),
  };
});

// ---- Its price

watch(() => settings.value?.language, applyLanguage, { immediate: true });
watch(() => settings.value?.textColors, applyTextColors, { immediate: true, deep: true });
watch(() => settings.value?.overlay.strikeRemoved, applyStrikeRemoved, { immediate: true });

/** Each at most once an hour, whatever asks for it. */
function refreshMarket() {
  const now = settings.value;
  if (!now) return;
  refreshPrices(now.prices);
  const isUnique = item.value?.rarity === "Unique" && shown.value.side === "price";
  if (now.prices?.enabled && (now.screenRead || isUnique)) refreshUniques(now.prices);
}
watch([settings, shown], refreshMarket);

const leagues = followLeague(() => (settings.value ? (settings.value.prices?.league ?? "") : undefined), refreshMarket);
const { league } = leagues;
const problem = (text: string) => { shown.value = { ...shown.value, problem: text }; nextTick(overlay.refit); };
watch(league, (known) => { if (known && shown.value.problem === t(LEAGUE_UNKNOWN)) problem(""); });

/** The item's search on the official site, in the browser. */
async function openSite() {
  const one = item.value;
  if (!one) return;
  if (!(await leagues.resolve())) return problem(t(LEAGUE_UNKNOWN));
  const name = goods(one);
  if (name !== undefined) {
    const address = exchangeUrl(name, modData, league.value, settings.value?.trade?.saleType);
    if (address) await openUrl(address);
    return;
  }
  const { query, found } = tradeSearch(one, modData, settings.value?.trade);
  if (!found.searchable) return problem(t(UNKNOWN_BASE));
  debugLog(`trade site, ${league.value}: ${JSON.stringify(query)}; unknown there: ${found.unknown.join(" | ") || "none"}`);
  await openUrl(tradeUrl(query, league.value));
}

const lowest = createMarketPrices({
  search: (where, query) => invoke("trade_search", { league: where, query }),
  fetch: (searchId, ids) => invoke("trade_fetch", { searchId, ids }),
});

// ---- The buttons

const priceCheck = useTemplateRef<InstanceType<typeof TradePanel>>("priceCheck");
/** The price check; in it already, its search on the trade site. */
function onPrice() {
  if (over.value || shown.value.side !== "price") return showSide("price");
  return priceCheck.value ? priceCheck.value.search() : openSite();
}
async function onCurrencies() {
  await change({ overlay: { currencyBar: settings.value?.overlay.currencyBar === false } });
  await overlay.widen();
}
async function openHelp() {
  await overlay.close();
  await invoke("open_help");
}
async function openOptions(search: string | null = null) {
  await overlay.close();
  await invoke("open_options", { search });
}
const PRESSED = {
  currencies: onCurrencies,
  price: onPrice,
  craft: () => show(toggled(shown.value, "craft")),
  help: openHelp,
  options: () => openOptions(),
  pin: overlay.togglePin,
  close: overlay.close,
};

async function saveMapCheck(check: MapCheck) {
  if (!settings.value) return;
  const mapCheck = changesBetween(settings.value.mapCheck, check);
  settings.value = { ...settings.value, mapCheck: check };
  await saveSettings({ mapCheck });
}

/** What the options say of the item's score, and of the offers'. */
const scored = computed(() => {
  const [one, check] = [item.value, options.value];
  const rules = profileRules(settings.value);
  const own = !!one && !!check?.showScore && !scoreSkipped(one, check.scoreSkip);
  const offers = !!one && !!check?.showScore && !scoreSkipped(one, check.tradeSkip);
  return {
    rules,
    levels: own ? check.levels : undefined,
    offerRules: offers ? rules : undefined,
    offerLevels: check?.tradeVerdicts !== false ? check?.levels : undefined,
  };
});
const back = computed(() => (!item.value ? t("Close") : shown.value.side === "price" ? t("Back to the price check") : t("Back to the item")));

// ---- What the shortcuts bring

function onCopy(event: ItemCopyEvent) {
  const copied = event.error === undefined ? readItem(event.text) : null;
  const next = afterCopy(shown.value, event, { item: copied, sides: sidesOf(copied), notAnItem: t("This text is not a Path of Exile 2 item.") }, overlay.visible.value);
  if (next === shown.value) return;
  bring(next);
  if (event.show === "site" && copied && sidesOf(copied).price) openSite();
}

interface ScreenRead { session: number; lines: ScreenLine[]; error: string | null; auto: boolean }
/** The last read that is over. */
let cancelled = 0;
async function onRead({ session, lines, error, auto }: ScreenRead) {
  const before = cancelled;
  const now = settings.value;
  const market = now?.prices?.enabled ? prices.snapshot : null;
  const labelled = await labelScreen(lines, {
    auto,
    market: market && {
      ...market,
      uniques: uniques.snapshot?.league === market.league ? uniques.snapshot : null,
      lowest: (queries) => lowest(queries, market.league, market.units),
    },
    item: lastWithModifiers.value,
    data: modData,
    standOut: !!now?.screenReadBest,
    exchange: market ? (read) => exchangeLabels(read, market) : undefined,
  }, (labels: Label[], keep: boolean) => invoke("show_labels", { labels, session, keep }));
  if (!labelled && !auto && before === cancelled) bring({ ...shown.value, side: "item", over: { what: "read", session, lines, error }, problem: "" });
}
function onReadOver() {
  cancelled++;
  if (over.value?.what === "read") showOver(null);
}

const me = getCurrentWindow().label;
const listening: (() => void)[] = [];
let gone = false;
async function hear<T>(event: string, heard: (payload: T) => void) {
  const stop = await listen<T>(event, ({ payload }) => heard(payload));
  if (gone) stop(); else listening.push(stop);
}
/** Only what is for this window. */
const mine = <T extends { window: string }>(heard: (payload: T) => void) => (payload: T) => { if (payload.window === me) heard(payload); };
const follow = (now: Settings) => { settings.value = now; leagues.check(); };

onMounted(async () => {
  document.documentElement.classList.add("overlay");
  watchDebugState();
  follow(await getSettings());
  await Promise.all([
    hear<Settings>("settings-changed", follow),
    hear("item-copy", mine<ItemCopyEvent>(onCopy)),
    hear("screen-read", mine<ScreenRead & { window: string }>(onRead)),
    hear("ocr-cancelled", onReadOver),
    hear<string | null>("overlay-hidden", (label) => { if (!label || label === me) overlay.closed(); }),
    // Back from the options or the help.
    hear("reopen-overlay", () => { if (!isEmpty(shown.value)) overlay.open(true); }),
  ]);
  // From here on it can be sent something.
  invoke("overlay_ready").catch(() => {});
});
onUnmounted(() => {
  gone = true;
  leagues.stop();
  listening.forEach((stop) => stop());
});
</script>

<template>
  <div ref="panel" class="panel" :class="{ taken, moving, tinted: colourOf('title', colours, options) }" :style="looks" @pointerdown="overlay.grab" @pointermove="overlay.move" @pointerup="overlay.drop" @pointercancel="overlay.drop">
    <span v-if="debugState.recording" class="recording" :title="t('Recording a problem')"></span>
    <OverlayButtons
      :currencies="itemAlone && !goodsName && shown.side === 'item' ? withBar : undefined"
      :price="sides.price ? shown.side === 'price' && !over : undefined"
      :craft="item && over?.what !== 'read' ? over?.what === 'craft' : undefined"
      :pinned="pinned" @press="(name) => PRESSED[name]()" @room="(room) => (buttonsRoom = room)"
    />
    <p v-if="shown.problem" class="problem" role="alert">{{ shown.problem }}</p>
    <nav v-if="sides.map && over?.what !== 'read'">
      <button type="button" :class="{ on: shown.side === 'map' && !over }" @click="showSide('map')">{{ t("Map check") }}</button>
      <button type="button" :class="{ on: shown.side === 'item' && !over }" @click="showSide('item')">{{ t("Crafting") }}</button>
      <button v-if="sides.price" type="button" :class="{ on: shown.side === 'price' && !over }" @click="showSide('price')">{{ t("Price") }}</button>
    </nav>

    <ScreenReadView v-if="over?.what === 'read'" :lines="over.lines" :error="over.error" :item="lastWithModifiers" @back="showOver(null)" @layout="overlay.refit" />
    <AdvancedTrading
      v-else-if="over?.what === 'search'"
      :item="item" :start="over.start" :options="settings?.trade" :league="league" :back="back" :rules="scored.offerRules" :score-levels="scored.offerLevels"
      @back="showOver(null)" @layout="overlay.refit"
    />
    <CraftingView
      v-else-if="over" :item="item" :units="settings?.prices?.enabled ? settings.prices.units : []" :show-chances="settings?.showChances"
      @back="showOver(null)" @layout="overlay.refit"
    />
    <template v-else-if="item && settings">
      <MapCheckView v-if="shown.side === 'map'" :item="item" :check="settings.mapCheck" @change="saveMapCheck" @layout="overlay.refit" />
      <MarketView
        v-else-if="goodsName" :item="item" :name="goodsName" :units="settings.prices?.units" :league="league" :sellers="shown.side === 'price'" :options="settings.trade"
        @advanced="showOver({ what: 'search', start: null })" @layout="overlay.refit"
      />
      <TradePanel
        v-else-if="shown.side === 'price'" ref="priceCheck"
        :item="item" :options="settings.trade" :league="league" :rules="options?.tradeVerdicts ? scored.offerRules : undefined" :score-levels="scored.offerLevels"
        :grade-rules="scored.rules" :own-levels="scored.levels"
        @frame="(now) => colour('price', now)" @back="showSide('item')" @craft="showOver({ what: 'craft' })" @advanced="(start) => showOver({ what: 'search', start })" @layout="overlay.refit"
      />
      <ItemView
        v-else
        :item="item" :item-text="shown.text" :columns="columns" :hidden="settings.overlay.hiddenSections"
        :currency-bar="withBar" :default-currencies="settings.defaultCurrencies" :multi-currency="settings.currencyMulti" :price-units="settings.prices?.enabled ? settings.prices.units : []" :show-chances="settings.showChances"
        :rules="scored.rules" :score-levels="scored.levels"
        :my-gear="settings.myGear" :compare="options?.compare !== false" :compare-now="shown.compare" :weapon-sets="options?.weaponSets" :active-set="options?.activeSet"
        @frame="(now) => colour('item', now)" @rules="async (rules) => { settings = await saveProfileRules(rules); }" @save-gear="(slot, text) => change({ myGear: { [slot]: text } })"
        @open-option="openOptions" @layout="overlay.refit"
      />
    </template>
  </div>
  <div v-for="edge in EDGES" :key="edge" class="edge" :class="edge" @mousedown.prevent="overlay.resizeFrom(edge)"></div>
  <i v-if="pinned" class="corner" aria-hidden="true"></i>
</template>

<style>
html.overlay, html.overlay body { background: transparent; overflow: hidden; }
</style>

<style scoped>
.panel {
  position: relative; box-sizing: border-box; min-height: 2.8rem; max-height: 100vh; padding: 0.6rem 0.8rem; overflow-y: auto;
  border: 1px solid #46626a; border-radius: 4px; user-select: none;
}
.panel.taken { max-height: none; }
.panel.moving { cursor: move; }
.problem { margin: 0; padding-right: var(--buttons); color: #e07a5f; }

nav { display: flex; flex-wrap: wrap; gap: 0.3rem; margin: 0 var(--buttons) 0.5rem 0; }
nav button { padding: 0.15rem 0.6rem; border: 1px solid #2b3d42; border-radius: 4px; background: #17262a; color: #9db0b0; font: inherit; font-size: 0.85em; cursor: pointer; }
nav button:hover { color: #eaf0ea; }
nav button.on { border-color: #a37a2c; background: #2e2a18; color: #ffcf70; }

/* The titles stop before the buttons. An item's heading has a second line, which does too. */
.panel :deep(:is(h2, .item-head)) { padding-right: var(--buttons); overflow-wrap: break-word; }
.panel :deep(.item-head h2) { padding-right: 0; }
/* The heading stays at the top, right against the panel's edge, while the rest goes under it. */
.panel :deep(.item-head) {
  position: sticky; top: -0.6rem; z-index: 2; margin: -0.45rem 0 -0.15rem; padding-top: 0.45rem; padding-bottom: 0.3rem;
  background: var(--title); box-shadow: 0 0.35rem 0.35rem -0.2rem var(--title);
}
/* In the item's colour, it goes from one side of the panel to the other: a wide shadow, cut at its own height. */
.panel.tinted :deep(.item-head) { box-shadow: 0 0 0 100vmax var(--title); clip-path: inset(0 -100vmax); }
/* The currencies stay as well, under the buttons; more than the window can hold scroll on their own. */
.panel :deep(.currency-bar) { position: sticky; top: 2.2em; z-index: 1; align-self: flex-start; max-height: calc(100vh - 4.5em); overflow-y: auto; scrollbar-width: none; }
.panel.tinted :deep(.currency-bar) { top: calc(var(--head-h) - 0.3rem); margin-top: calc(var(--head-h) + 0.3em); }

.recording { position: absolute; top: 4px; left: 4px; z-index: 5; width: 8px; height: 8px; border-radius: 50%; background: #ff4b3e; pointer-events: none; animation: recording 1.2s infinite; }
@keyframes recording { 50% { opacity: 0.25; } }

.edge { position: fixed; z-index: 10; }
:is(.North, .South) { left: 8px; right: 8px; height: 6px; cursor: ns-resize; }
:is(.East, .West) { top: 8px; bottom: 8px; width: 6px; cursor: ew-resize; }
:is(.NorthEast, .NorthWest, .SouthEast, .SouthWest) { width: 14px; height: 14px; }
:is(.NorthEast, .SouthWest) { cursor: nesw-resize; }
:is(.NorthWest, .SouthEast) { cursor: nwse-resize; }
:is(.North, .NorthEast, .NorthWest) { top: 0; }
:is(.South, .SouthEast, .SouthWest) { bottom: 0; }
:is(.East, .NorthEast, .SouthEast) { right: 0; }
:is(.West, .NorthWest, .SouthWest) { left: 0; }
.corner { position: fixed; right: 3px; bottom: 3px; width: 10px; height: 10px; border: solid #6fd08c; border-width: 0 2px 2px 0; opacity: 0.7; pointer-events: none; }
</style>
