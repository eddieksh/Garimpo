<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { applyLanguage, t } from "../i18n";
import { debugState, watchDebugState } from "../debug";
import { emit, listen, type UnlistenFn } from "@tauri-apps/api/event";
import OptionsPanel from "../components/OptionsPanel.vue";
import ItemView from "../components/ItemView.vue";
import { scoreSkipped } from "../item/item-rules";
import TitleBar from "../components/TitleBar.vue";
import SideNav from "../components/SideNav.vue";
import { isPlace, type Place } from "../places";
import HomePanel from "../components/HomePanel.vue";
import CrashDialog from "../components/CrashDialog.vue";
import WhatsNew from "../components/WhatsNew.vue";
import HelpGuide from "../components/HelpGuide.vue";
import HelpPage from "../components/HelpPage.vue";
import NotepadPanel from "../components/NotepadPanel.vue";
import { createPlayedReturn } from "../wealth/played-return";
import WealthPanel from "../components/WealthPanel.vue";
import HunterPanel from "../components/HunterPanel.vue";
import MarketPanel from "../components/MarketPanel.vue";
import MapsPanel from "../components/MapsPanel.vue";
import CraftProfitPanel from "../components/CraftProfitPanel.vue";
import { hunter, startHunter } from "../hunter/service";
import { invoke } from "@tauri-apps/api/core";
import { installUpdate, watchUpdates, updateState } from "../updates";
import { applyStrikeRemoved, applyTextColors, getSettings, saveSettings, type Settings } from "../settings";
import { prices, refreshPrices } from "../prices";
import { marketName } from "../item/market";
import MarketView from "../components/MarketView.vue";
import type { ParsedItem } from "../item/parser";
import type { ItemCopyEvent } from "../events";
import { modData, modDataVersion, readItem, refreshModData } from "../mod-data";
import { profileRules, saveProfileRules } from "../profiles";

const item = ref<ParsedItem | null>(null);
// Each item shown: prices refreshed if they're over an hour old (one request at most).
watch(item, () => {
  if (settings.value?.prices) refreshPrices(settings.value.prices);
});
/** Currency, runes, essences…: their price (as in the overlay), not the crafting view. */
const market = computed(() => (item.value ? marketName(item.value, modData, prices.snapshot?.values) : undefined));
const error = ref<string | null>(null);
const pasted = ref("");
const settings = ref<Settings | null>(null);
/** Options view, instead of the others. */
const optionsOpen = ref(false);
/** Help view: each feature and how to use it. */
const helpOpen = ref(false);
const wealthOpen = ref(false);
/** Deal hunter, market, craft profit, the item or the maps; "": home. */
type Tool = "hunter" | "market" | "profit" | "item" | "maps";
const tool = ref<"" | Tool>("");
/** The view shown, for the navigation. */
const place = computed<Place>(() =>
  notepadOpen.value ? "notepad" : wealthOpen.value ? "wealth" : optionsOpen.value ? "options" : helpOpen.value ? "help" : tool.value || "home",
);
function go(to: Place) {
  openedFrom.value = null;
  if (to === "notepad") return openNotepad();
  notepadOpen.value = false;
  wealthOpen.value = to === "wealth";
  optionsOpen.value = to === "options";
  helpOpen.value = to === "help";
  tool.value = to === "hunter" || to === "market" || to === "profit" || to === "item" || to === "maps" ? to : "";
}
const playedPending = ref(false);
const playedReturn = createPlayedReturn(
  (pending) => { playedPending.value = pending; },
  () => invoke("send_played", { windowAction: "return" }),
);
watch([wealthOpen, optionsOpen, helpOpen], () => playedReturn.cancel(), { flush: "sync" });
const notepadOpen = ref(false);
/** The note to open for editing (double-click on a screen note); `seq` refocuses the same note again. */
const noteToEdit = ref<{ index: number; seq: number }>();
function openNotepad(event?: { payload?: unknown }) {
  const index = event?.payload;
  if (typeof index === "number" && Number.isInteger(index) && index >= 0) noteToEdit.value = { index, seq: (noteToEdit.value?.seq ?? 0) + 1 };
  openedFrom.value = null;
  optionsOpen.value = false;
  helpOpen.value = false;
  wealthOpen.value = false;
  notepadOpen.value = true;
}
watch([optionsOpen, helpOpen, wealthOpen], (views) => { if (views.some(Boolean)) notepadOpen.value = false; });
watch([optionsOpen, helpOpen, wealthOpen, notepadOpen], (views) => { if (views.some(Boolean)) tool.value = ""; });
/** The title bar's pin. */
const pinned = ref(false);
watch([optionsOpen, helpOpen], ([options, help]) => { if (options || help) wealthOpen.value = false; });
watch(optionsOpen, (open) => open && (helpOpen.value = false));
watch(helpOpen, (open) => open && (optionsOpen.value = false));
watch(() => settings.value?.language, applyLanguage, { immediate: true });
watch(() => settings.value?.textColors, applyTextColors, { immediate: true, deep: true });
watch(() => settings.value?.overlay.strikeRemoved, applyStrikeRemoved, { immediate: true });

/** Options or help opened from the overlay's buttons: "Back" in the title bar goes back to the overlay. */
interface OpenedFrom {
  fromOverlay: boolean;
  wasVisible: boolean;
}
const openedFrom = ref<OpenedFrom | null>(null);
watch([optionsOpen, helpOpen], ([options, help]) => {
  if (options || help || !openedFrom.value) return;
  const hideMain = !openedFrom.value.wasVisible;
  openedFrom.value = null;
  invoke("back_to_overlay", { hideMain }).catch(() => {});
});

const itemText = ref("");
/** "This is my gear": the item saved in the settings, by hand only. */
async function saveGear(slot: string, text: string | null) {
  settings.value = await saveSettings({ myGear: { [slot]: text || null } });
}

/**
 * Shows an item. A copy in game (fromGame) keeps the view in use: the overlay shows the
 * item, and the main window (often pinned) stays where it was, the item ready under "Item".
 */
function showItem(text: string, fromGame = false) {
  if (!fromGame || place.value === "home") go("item");
  itemText.value = text;
  item.value = readItem(text);
  error.value = item.value ? null : t("This text is not a Path of Exile 2 item.");
}

/** The trade site accepted a live search: said to the floating bar too. */
const hunting = computed(() => !!settings.value?.hunter.enabled && Object.values(hunter.statuses).some((s) => s.state === "watching"));
watch(hunting, (on) => { emit("hunting", on).catch(() => {}); });

let stopHunter: (() => void) | undefined;
let stopUpdates: (() => void) | undefined;
let unlisten: UnlistenFn | undefined;
let unlistenSettings: UnlistenFn | undefined;
let unlistenOptions: UnlistenFn | undefined;
let unlistenHelp: UnlistenFn | undefined;
let unlistenNotepad: UnlistenFn | undefined;
let unlistenSearch: UnlistenFn | undefined;
let unlistenGo: UnlistenFn | undefined;
/** A search for the options, from a line of the overlay (a new object each time, so it runs again). */
const optionsSearch = ref<{ text: string } | null>(null);
function dismissMainView() {
  playedReturn.cancel();
  notepadOpen.value = false;
  tool.value = "";
  // Clear the return route first: closing must never reopen an overlay.
  openedFrom.value = null;
  optionsOpen.value = false;
  helpOpen.value = false;
  optionsSearch.value = null;
}
onMounted(async () => {
  watchDebugState();
  try {
    settings.value = await getSettings();
    stopUpdates = watchUpdates();
    stopHunter = startHunter(() => settings.value);
    refreshPrices(settings.value.prices);
    refreshModData();
    unlistenSettings = await listen<Settings>("settings-changed", ({ payload }) => {
      settings.value = payload;
      refreshPrices(payload.prices);
    });
    unlistenHelp = await listen<OpenedFrom | null>("open-help", ({ payload }) => {
      helpOpen.value = true;
      openedFrom.value = payload?.fromOverlay ? payload : null;
    });
    unlistenOptions = await listen<OpenedFrom | null>("open-options", ({ payload }) => {
      openedFrom.value = payload?.fromOverlay ? payload : null;
      optionsOpen.value = true;
    });
    unlistenNotepad = await listen("open-notepad", openNotepad);
    // The floating bar over the game (DockView.vue).
    unlistenGo = await listen<string>("go-to", ({ payload }) => { if (isPlace(payload)) go(payload); });
    unlistenSearch = await listen<string>("options-search", ({ payload }) => (optionsSearch.value = { text: payload }));
    unlisten = await listen<ItemCopyEvent>("item-copy", ({ payload }) => {
      if (payload.status === "copied") showItem(payload.text, true);
      else error.value = payload.error;
    });
  } catch {
    // Running in a plain browser (frontend development): no Tauri events.
  }
});
onUnmounted(() => {
  playedReturn.cancel();
  stopHunter?.();
  stopUpdates?.();
  unlisten?.();
  unlistenSettings?.();
  unlistenOptions?.();
  unlistenHelp?.();
  unlistenSearch?.();
  unlistenNotepad?.();
  unlistenGo?.();
});
/** Each view starts at its top, not where the one before was scrolled to. */
const content = ref<HTMLElement | null>(null);
watch(place, () => content.value?.scrollTo(0, 0), { flush: "post" });
</script>

<template>
  <div class="window">
  <TitleBar
    :played-pending="playedPending"
    @closing="dismissMainView"
    @abandon-played="playedReturn.cancel()"
    @pinned="(on) => (pinned = on)"
    :back-open="!!openedFrom?.fromOverlay && (optionsOpen || helpOpen)"
    @back="optionsOpen = helpOpen = false"
  />
  <div class="body">
  <SideNav :place="place" :hunting="hunting" @go="go" />
  <main ref="content" class="container">
    <div v-if="updateState.available" class="update-banner">
      <strong>{{ t("Garimpo {version} is available.", { version: updateState.available.version }) }}</strong>
      <button v-if="updateState.progress === null" @click="installUpdate">{{ t("Install and restart") }}</button>
      <span v-else>{{ t("Downloading… {percent}%", { percent: updateState.progress }) }}</span>
      <span v-if="updateState.failed" class="failed">{{ t(updateState.message) }}</span>
    </div>
    <div v-if="debugState.recording" class="recording-banner">
      <span class="dot"></span> {{ t("Recording a problem") }}
      <button @click="go('options')">{{ t("Options") }}</button>
    </div>
    <NotepadPanel v-if="notepadOpen && settings" :settings="settings" :focus-note="noteToEdit" @saved="settings = $event" />
    <WealthPanel v-else-if="wealthOpen" :settings="settings" :pinned="pinned" @played-sending="playedReturn.begin()" @played-finished="playedReturn.finish()" @chat-options="optionsSearch = { text: t('Send /played') }; optionsOpen = true" />
    <HunterPanel v-else-if="tool === 'hunter' && settings" :settings="settings" @saved="settings = $event" @login-options="optionsSearch = { text: 'POESESSID' }; optionsOpen = true" />
    <MarketPanel v-else-if="tool === 'market' && settings" :settings="settings" @saved="settings = $event" />
    <CraftProfitPanel v-else-if="tool === 'profit' && settings" :settings="settings" />
    <MapsPanel v-else-if="tool === 'maps' && settings" :settings="settings" @saved="settings = $event" @marks="optionsSearch = { text: t('Map check') }; optionsOpen = true" />
    <HomePanel v-else-if="place === 'home' && settings" :settings="settings" @go="go" />
    <template v-else>
    <template v-if="optionsOpen">
      <h1 class="options-title">{{ t("Options") }}</h1>
      <OptionsPanel :start-search="optionsSearch" />
    </template>
    <HelpPage v-else-if="helpOpen" :settings="settings" @open-options="optionsOpen = true" />
    <template v-else>
    <div v-if="!item" class="no-item">
      <h1>{{ t("No item yet") }}</h1>
      <p class="hint">{{ t("Hover an item in the game and press {key}: it shows over the game, and here.", { key: settings?.shortcuts.modCheck.label ?? "Alt + V" }) }}</p>
    </div>
    <details class="guide-folded">
      <summary>{{ t("What Garimpo does") }}</summary>
      <HelpGuide :settings="settings" @open-options="optionsOpen = true" @open-help="helpOpen = true" />
    </details>

    <p v-if="error" class="error">{{ error }}</p>
    <MarketView
      v-if="item && market"
      :item="item"
      :name="market"
      :units="settings?.prices?.units"
      :league="prices.snapshot?.league ?? 'Standard'"
      :sellers="false"
      :options="settings?.trade"
    />
    <ItemView v-else-if="item" :item="item" currency-bar :default-currencies="settings?.defaultCurrencies" :multi-currency="settings?.currencyMulti" :show-chances="settings?.showChances"
      :price-units="settings?.prices?.enabled ? settings.prices.units : []"
      :rules="profileRules(settings)"
      :score-levels="settings?.itemCheck?.showScore && !scoreSkipped(item, settings.itemCheck.scoreSkip) ? settings?.itemCheck?.levels : undefined"
      :my-gear="settings?.myGear"
      :item-text="itemText"
      :compare="settings?.itemCheck?.compare !== false"
      @rules="async (r) => (settings = await saveProfileRules(r))"
      @save-gear="saveGear"
      :weapon-sets="settings?.itemCheck?.weaponSets"
      :active-set="settings?.itemCheck?.activeSet" />

    <details class="debug">
      <summary>{{ t("Test without the game: paste item text") }}</summary>
      <textarea v-model="pasted" rows="10" :placeholder="t('Paste the text copied with Ctrl+C')"></textarea>
      <button @click="showItem(pasted)">{{ t("Parse") }}</button>
    </details>
    <p class="hint data">{{ t("Mod data: RePoE PoE2 {version} ({date})", { version: modDataVersion.version, date: modDataVersion.date }) }}</p>
    </template>
    </template>
  </main>
  </div>
  <WhatsNew />
  <CrashDialog />
  </div>
</template>

<style scoped>
/* The title bar stays put; only the content scrolls. */
.window { display: flex; flex-direction: column; height: 100vh; border: 1px solid #203236; box-sizing: border-box; }
.body { flex: 1; min-height: 0; display: flex; }
.container { flex: 1; min-width: 0; overflow-y: auto; padding: 1.4rem 1.7rem; }
.no-item { margin-bottom: 1rem; }
.no-item h1 { margin: 0 0 0.3rem; font-size: 1.25rem; color: #f2b84b; }
.failed { color: #ff8a7a; }
.hint { color: #9db0b0; margin: 0 0 0.4rem; }
.recording-banner {
  display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.6rem; padding: 0.35rem 0.7rem;
  border: 1px solid #e0574a; background: #2a1210; color: #ff8a7e; border-radius: 4px;
}
.recording-banner button { margin-left: auto; background: #3a1512; color: #ff8a7e; border: 1px solid #e0574a; padding: 0.1rem 0.6rem; cursor: pointer; }
.recording-banner .dot { width: 0.6em; height: 0.6em; border-radius: 50%; background: #ff4b3e; animation: blink 1.2s infinite; }
@keyframes blink { 50% { opacity: 0.25; } }
.update-banner {
  display: flex; align-items: center; gap: 0.6rem; margin-bottom: 0.6rem; padding: 0.4rem 0.7rem;
  border: 1px solid #6fd08c; border-radius: 4px; background: #15352a; color: #eaf0ea;
}
.update-banner button { margin-left: auto; border-radius: 6px; background: #6fd08c; color: #0a1416; border: none; padding: 0.2rem 0.7rem; cursor: pointer; }
.error { color: #e07a5f; }
.guide-folded { color: #9db0b0; margin-bottom: 0.6rem; }
.guide-folded summary { cursor: pointer; margin-bottom: 0.4rem; }
.data { margin-top: 1rem; font-size: 0.85em; opacity: 0.8; }
.options-title { font-size: 1.25rem; color: #f2b84b; margin: 0 0 0.4rem; }
.debug { margin-top: 1.5rem; color: #9db0b0; }
.debug textarea { width: 100%; margin: 0.5rem 0; background: #17262a; color: #eaf0ea; border: 1px solid #2b3d42; }
.debug button { background: #2b3d42; color: #eaf0ea; border: 1px solid #46626a; padding: 0.3rem 0.8rem; cursor: pointer; }
</style>
