<script setup lang="ts">
// The main window: its frame, the menu, and the place one is at. What runs as long as Garimpo does
// (the hunter, prices, updates, the game's data) is started here, whatever is shown.
import { computed, onMounted, onUnmounted, ref, useTemplateRef, watch } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen, type UnlistenFn } from "@tauri-apps/api/event";
import CraftProfitPanel from "../craft/CraftProfitPanel.vue";
import { refreshModData } from "../data/mod-data";
import HunterPanel from "../hunter/HunterPanel.vue";
import { startCraftAlerts } from "../craft/craft-alert";
import DemandPanel from "../demand/DemandPanel.vue";
import { startDemand } from "../demand/service";
import { hunter, startHunter } from "../hunter/service";
import { applyLanguage, t } from "../i18n/i18n";
import ItemPanel from "../item/ItemPanel.vue";
import MapsPanel from "../maps/MapsPanel.vue";
import MarketPanel from "../market/MarketPanel.vue";
import { refreshPrices } from "../market/prices";
import NotepadPanel from "../notes/NotepadPanel.vue";
import OptionsPanel from "../options/OptionsPanel.vue";
import { applyStrikeRemoved, applyTextColors, getSettings, type Settings } from "../options/settings";
import { createWindowReturn } from "../wealth/window-return";
import WealthPanel from "../wealth/WealthPanel.vue";
import CrashDialog from "./CrashDialog.vue";
import { debugState, watchDebugState } from "./debug";
import type { ItemCopyEvent } from "./events";
import HelpPage from "./HelpPage.vue";
import HomePanel from "./HomePanel.vue";
import { useNavigation, type OpenedFrom } from "./navigation";
import SideNav from "./SideNav.vue";
import TitleBar from "./TitleBar.vue";
import { installUpdate, updateState, watchUpdates } from "./updates";
import WhatsNew from "./WhatsNew.vue";

const settings = ref<Settings | null>(null);
const saved = (now: Settings) => { settings.value = now; };
watch(settings, (now) => {
  if (!now) return;
  applyLanguage(now.language);
  applyTextColors(now.textColors);
  applyStrikeRemoved(now.overlay.strikeRemoved);
  refreshPrices(now.prices);
});

const { place, go, goTo, open, back, leave, canGoBack } = useNavigation((hideMain) => { invoke("back_to_overlay", { hideMain }).catch(() => {}); });
const page = useTemplateRef<HTMLElement>("page");
watch(place, () => page.value?.scrollTo(0, 0), { flush: "post" });

/** What to look for in the options, when something elsewhere leads to one of them. */
const wantedOption = ref<{ text: string } | null>(null);
function goToOption(text: string) {
  go("options");
  wantedOption.value = { text };
}

// Wealth can ask the game for /played: the game comes in front, then this window returns.
const pinned = ref(false);
const playedPending = ref(false);
const played = createWindowReturn((pending) => { playedPending.value = pending; }, () => invoke("played_window", { back: true }));
watch(place, () => played.cancel(), { flush: "sync" });

function onClosing() {
  played.cancel();
  leave();
  wantedOption.value = null;
}

// The item last copied. The overlay shows it: here, it is only kept ready under Item.
const copied = ref("");
const copyProblem = ref("");
function onCopy(event: ItemCopyEvent) {
  copyProblem.value = event.error ?? "";
  if (event.error !== undefined) return;
  copied.value = event.text;
  if (place.value === "home") go("item");
  if (settings.value) refreshPrices(settings.value.prices);
}

/** A note clicked twice on the screen: to write in it. A new object each time, for the same note again. */
const noteToEdit = ref<{ index: number; seq: number }>();
let seq = 0;
function onNotepad(index: unknown) {
  if (Number.isInteger(index)) noteToEdit.value = { index: index as number, seq: ++seq };
  go("notepad");
}

const hunting = computed(() => !!settings.value?.hunter.enabled && Object.values(hunter.statuses).some(({ state }) => state === "watching"));
watch(hunting, (on) => { emit("hunting", on).catch(() => {}); });

const running: (() => void)[] = [];
let gone = false;
async function hear<T>(event: string, heard: (payload: T) => void) {
  const stop: UnlistenFn = await listen<T>(event, ({ payload }) => heard(payload));
  if (gone) stop(); else running.push(stop);
}
onMounted(async () => {
  watchDebugState();
  try {
    await Promise.all([
      hear("settings-changed", saved),
      hear("item-copy", onCopy),
      hear("open-options", (from: OpenedFrom | null) => open("options", from)),
      hear("open-help", (from: OpenedFrom | null) => open("help", from)),
      hear("options-search", (text: string) => { wantedOption.value = { text }; }),
      hear("open-notepad", onNotepad),
      hear("go-to", goTo),
    ]);
    settings.value ??= await getSettings();
  } catch {
    return; // A browser, without Garimpo around it.
  }
  if (gone) return;
  running.push(watchUpdates(), startHunter(() => settings.value), startCraftAlerts(() => settings.value), startDemand(() => settings.value));
  refreshModData();
});
onUnmounted(() => {
  gone = true;
  played.cancel();
  for (const stop of running) stop();
});
</script>

<template>
  <div class="window">
    <TitleBar :back-open="canGoBack" :played-pending="playedPending" @back="back" @closing="onClosing" @abandon-played="played.cancel()" @pinned="(on) => (pinned = on)" />
    <div class="body">
      <SideNav :place="place" :hunting="hunting" @go="go" />
      <main ref="page">
        <aside v-if="updateState.available" class="update">
          {{ t("Garimpo {version} is available.", { version: updateState.available.version }) }}
          <span v-if="updateState.failed" class="failed" role="alert">{{ t(updateState.message) }}</span>
          <span v-if="updateState.progress !== null" role="status">{{ t("Downloading… {percent}%", { percent: updateState.progress }) }}</span>
          <button v-else type="button" @click="installUpdate">{{ t("Install and restart") }}</button>
        </aside>
        <aside v-if="debugState.recording" class="recording">
          {{ t("Recording a problem") }}
          <button type="button" @click="go('options')">{{ t("Options") }}</button>
        </aside>

        <template v-if="settings">
          <HomePanel v-if="place === 'home'" :settings="settings" @go="go" />
          <HunterPanel v-else-if="place === 'hunter'" :settings="settings" @saved="saved" @login-options="goToOption('POESESSID')" />
          <MarketPanel v-else-if="place === 'market'" :settings="settings" @saved="saved" />
          <CraftProfitPanel v-else-if="place === 'profit'" :settings="settings" />
          <DemandPanel v-else-if="place === 'demand'" :settings="settings" @saved="saved" />
          <ItemPanel v-else-if="place === 'item'" :settings="settings" :text="copied" :problem="copyProblem" @saved="saved" @options="go('options')" @help="go('help')" />
          <MapsPanel v-else-if="place === 'maps'" :settings="settings" @saved="saved" @marks="goToOption(t('Map check'))" />
          <WealthPanel v-else-if="place === 'wealth'" :settings="settings" :pinned="pinned" @played-sending="played.begin()" @played-finished="played.finish()" @chat-options="goToOption(t('Send /played'))" />
          <NotepadPanel v-else-if="place === 'notepad'" :settings="settings" :focus-note="noteToEdit" @saved="saved" />
          <HelpPage v-else-if="place === 'help'" :settings="settings" @open-options="go('options')" />
          <template v-else>
            <h1>{{ t("Options") }}</h1>
            <OptionsPanel :start-search="wantedOption" />
          </template>
        </template>
      </main>
    </div>
    <WhatsNew />
    <CrashDialog />
  </div>
</template>

<style scoped>
.window { box-sizing: border-box; display: grid; grid-template: auto minmax(0, 1fr) / minmax(0, 1fr); height: 100vh; }
.body { display: flex; min-height: 0; }
main { flex: 1; min-width: 0; overflow-y: auto; padding: 1.4rem 1.7rem; }
h1 { margin: 0 0 0.5rem; font-size: 1.3rem; color: #f2b84b; }
aside { display: flex; align-items: center; gap: 0.75rem; margin-bottom: 0.8rem; padding: 0.45rem 0.9rem; background: #17262a; border-left: 3px solid; }
aside button { margin-left: auto; padding: 0.25rem 0.9rem; font: inherit; border: 0; cursor: pointer; }
.update { border-color: #6fd08c; }
.update button { background: #6fd08c; color: #0a1416; font-weight: 600; }
.recording { border-color: #ff5a4d; }
.recording button { background: #2b3d42; color: #eaf0ea; }
.failed { color: #ff8a7a; }
</style>
