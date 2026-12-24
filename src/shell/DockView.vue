<script setup lang="ts">
// The floating bar on the right edge of the game: Garimpo minimised. A click opens the main window
// on that view. Resting the mouse on it shows the names; dock.rs places the window around it.
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import LiveCraft from "../craft/LiveCraft.vue";
import AppIcon from "../ui/AppIcon.vue";
import logo from "../assets/garimpo.svg";
import { applyLanguage, t } from "../i18n/i18n";
import { BOTTOM_PLACES, TOP_PLACES, type Place } from "./places";
import { getSettings, saveSettings, type Settings } from "../options/settings";

const LINKS = [...TOP_PLACES, ...BOTTOM_PLACES].filter((p) => p.id !== "help");
/** Long enough for a mouse passing over the bar not to open it. */
const OPEN_AFTER = 250;
/** Pressed on the logo and moved this far: the bar is dragged, not clicked. */
const DRAG_FROM = 4;

const settings = ref<Settings | null>(null);
const folded = computed(() => !!settings.value?.dock?.folded);
/** The live craft profit is shown: the bar is a panel, that the mouse doesn't change. */
const live = computed(() => !!settings.value?.dock?.craft);
/** The bar is on the screen (dock.rs). */
const visible = ref(true);
/** The mouse rests on it: every view, with its name. */
const open = ref(false);
/** The deal hunter is watching the trade site (MainView.vue says so). */
const hunting = ref(false);
const bar = ref<HTMLElement | null>(null);

async function fit() {
  await nextTick();
  const el = bar.value;
  if (el) await invoke("dock_fit", { width: el.offsetWidth, height: el.offsetHeight }).catch(() => {});
}
watch([open, settings], fit);
// The live profit grows and shrinks with what it says.
const sizes = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(() => void fit());
watch(bar, (now) => { sizes?.disconnect(); if (now) sizes?.observe(now); });

let timer: ReturnType<typeof setTimeout> | undefined;
let pressedAt: number | null = null;
let dragged = false;
function enter() {
  clearTimeout(timer);
  if (live.value) return;
  timer = setTimeout(() => (open.value = true), OPEN_AFTER);
}
function leave() {
  clearTimeout(timer);
  if (pressedAt === null) open.value = false;
}

function press(e: PointerEvent) {
  if (e.button !== 0) return;
  pressedAt = e.screenY;
  dragged = false;
  (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  invoke("dock_drag", { phase: "start" }).catch(() => {});
}
function move(e: PointerEvent) {
  if (pressedAt === null || (!dragged && Math.abs(e.screenY - pressedAt) < DRAG_FROM)) return;
  dragged = true;
  invoke("dock_drag", { phase: "move" }).catch(() => {});
}
function release() {
  if (pressedAt === null) return;
  pressedAt = null;
  // Also after a plain click: the bar must stop following the mouse.
  invoke("dock_drag", { phase: "end" }).catch(() => {});
}

function go(view: Place | null) {
  if (view === null && dragged) return void (dragged = false);
  clearTimeout(timer);
  open.value = false;
  invoke("dock_open", { view }).catch(() => {});
}
async function toggleFold() {
  settings.value = await saveSettings({ dock: { folded: !folded.value } });
  open.value = false;
}

async function toggleLive() {
  settings.value = await saveSettings({ dock: { craft: !live.value } });
  open.value = false;
}

const unlisten: UnlistenFn[] = [];
onMounted(async () => {
  document.documentElement.classList.add("labels");
  const show = (next: Settings | null) => {
    applyLanguage(next?.language);
    settings.value = next;
  };
  unlisten.push(await listen<Settings>("settings-changed", ({ payload }) => show(payload)));
  unlisten.push(await listen<boolean>("hunting", ({ payload }) => (hunting.value = payload)));
  unlisten.push(await listen<boolean>("dock-shown", ({ payload }) => (visible.value = payload)));
  show(await getSettings().catch(() => null));
  await fit();
});
onUnmounted(() => {
  clearTimeout(timer);
  sizes?.disconnect();
  unlisten.forEach((off) => off());
});
</script>

<template>
  <nav ref="bar" class="dock" :class="{ open, live }" aria-label="Garimpo" @pointerenter="enter" @pointerleave="leave">
    <div class="top">
    <button class="brand" :aria-label="t('Open or put away Garimpo')" @pointerdown="press" @pointermove="move" @pointerup="release" @pointercancel="release" @click="go(null)">
      <img :src="logo" alt="" draggable="false" />
      <span v-if="live" class="name">{{ t("Live profit") }}</span>
      <span v-else-if="open" class="name">Garimpo</span>
      <span v-else-if="folded && hunting" class="dot"></span>
    </button>
    <button v-if="live" class="stop" :aria-label="t('Close the live profit')" @click="toggleLive"><AppIcon name="x" /></button>
    </div>
    <LiveCraft v-if="live && settings" :settings="settings" :visible="visible" />
    <div v-if="open || !folded" class="places">
      <button v-for="p in LINKS" :key="p.id" class="place" :aria-label="t(p.name)" @click="go(p.id)">
        <AppIcon :name="p.icon" />
        <span v-if="open" class="name">{{ t(p.name) }}</span>
        <span v-if="p.id === 'hunter' && hunting" class="dot"></span>
      </button>
    </div>
    <button v-if="!live && (open || !folded)" class="start" :aria-label="t('Live profit')" @click="toggleLive">
      <AppIcon name="coins" />
      <span v-if="open" class="name">{{ t("Live profit") }}</span>
    </button>
    <button v-if="open" class="fold" @click="toggleFold">
      <AppIcon :name="folded ? 'chevron-down' : 'chevron-up'" />
      <span class="name">{{ t(folded ? "Keep the icons shown" : "Show only the logo") }}</span>
    </button>
  </nav>
</template>

<style>
html.labels, html.labels body { background: transparent !important; overflow: hidden; }
</style>
<style scoped>
.dock {
  position: fixed; top: 0; right: 0; width: max-content; box-sizing: border-box; padding: 3px 0 3px 3px;
  display: flex; flex-direction: column; background: rgba(12, 24, 27, .82); border: 1px solid #2b3d42; border-right: none;
  border-radius: 10px 0 0 10px; user-select: none;
}
.top { display: flex; }
.top .brand { flex: 1; }
.places { display: flex; flex-direction: column; }
.live .places { flex-direction: row; justify-content: space-between; border-top: 1px solid #2b3d42; }
.live .places button { min-width: 0; padding: 0 5px; }
.live .places .dot { left: 16px; }
.start { color: #f2b84b; border-top: 1px solid #2b3d42; }
.dock.open, .dock.live { background: rgba(12, 24, 27, .97); }
button {
  position: relative; display: flex; align-items: center; gap: 10px; box-sizing: border-box; min-width: 36px; height: 34px;
  padding: 0 9px; font: inherit; font-size: 14px; color: #b4c4c3; background: none; border: none; cursor: pointer; text-align: left;
}
button:hover { color: #fff; background: #20363b; }
.brand { height: 38px; padding: 0 6px; touch-action: none; color: #eaf0ea; font-weight: 600; }
.brand img { width: 24px; height: 24px; pointer-events: none; }
button .icon-shape { width: 18px; height: 18px; }
.name { white-space: nowrap; padding-right: 8px; }
.fold { color: #84989a; font-size: 12px; }
.dot { position: absolute; top: 6px; left: 26px; width: 7px; height: 7px; border-radius: 50%; background: #6fd08c; }
</style>
