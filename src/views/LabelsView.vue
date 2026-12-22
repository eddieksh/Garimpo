<script setup lang="ts">
// Price labels over the game, at the right of each line a screen read priced (the Runeshape
// tome's runes…). The mouse goes through. labels.rs hides them at the next key,
// click or scroll, after 10 s, or when the game is left; the screen is not read again meanwhile.
import { onMounted, onUnmounted, ref } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getSettings, type Settings } from "../settings";

interface Label {
  x: number;
  y: number;
  height: number;
  text: string;
  /** A reward without a price: greyed. */
  muted?: boolean;
  /** The note while the list is read again by itself: "OCR ON", green dot. */
  live?: boolean;
  /** The most expensive line: in the chosen colour. */
  best?: boolean;
  /** The icon of the value's currency, and its short name if the icon can't be loaded. */
  icon?: string | null;
  unit?: string | null;
}
/** Icons that couldn't be loaded. */
const broken = ref(new Set<string>());
const labels = ref<Label[]>([]);
/** Hidden while the game isn't in front (the window stays on top of everything). */
const away = ref(false);
let enabled = false;
const bestColor = ref("#6fd08c");
let unlisten: UnlistenFn | undefined;
let unlistenSettings: UnlistenFn | undefined;
const dpr = () => window.devicePixelRatio || 1;
const reading = ref(false);
function close() {
  labels.value = [];
  invoke("hide_labels").catch(() => {});
}

onMounted(async () => {
  document.documentElement.classList.add("labels");
  const applySettings = (s: Settings | null) => {
    enabled = s?.screenRead ?? false;
    if (!enabled) close();
    bestColor.value = s?.screenReadBestColor || "#6fd08c";
  };
  applySettings(await getSettings().catch(() => null));
  unlistenSettings = await listen<Settings>("settings-changed", ({ payload }) => applySettings(payload));
  unlisten = await listen<{ labels: Label[]; names: string[] }>("labels", ({ payload }) => {
    if (!enabled) return;
    labels.value = payload.labels.map(label => ({ ...label, live: false }));
    away.value = false;
  });
});
onUnmounted(() => {
  unlisten?.();
  unlistenSettings?.();
});
</script>

<template>
  <div class="layer" :class="{ away }">
    <span
      v-for="(l, i) in labels"
      :key="i"
      class="tag"
      :class="{ muted: l.muted, best: l.best, priced: l.unit }"
      :style="{ '--best': bestColor, '--x': `${l.x / dpr() + 10}px`, top: `${(l.y + l.height / 2) / dpr()}px` }"
      ><template v-if="l.live"><span class="dot" :class="{ reading }" aria-hidden="true"></span><b class="on">OCR ON</b> · </template
      ><img v-if="l.icon && !broken.has(l.icon)" :src="l.icon" alt="" @error="broken.add(l.icon!)" /><span>{{ l.unit && (!l.icon || broken.has(l.icon)) ? `${l.text} ${l.unit}` : l.text }}</span></span
    >
  </div>
</template>

<style>
html.labels, html.labels body { background: transparent !important; overflow: hidden; }
</style>

<style scoped>
.layer { position: fixed; inset: 0; pointer-events: none; }
.layer.away { visibility: hidden; }
.tag {
  position: absolute;
  left: var(--x);
  /* Moved back onto the screen when it would go past its right edge. */
  transform: translate(min(0px, calc(100vw - 100% - 4px - var(--x))), -50%);
  padding: 0.1rem 0.45rem;
  border-radius: 4px;
  background: rgba(13, 24, 27, 0.92);
  border: 1px solid #6b5a2e;
  color: #ffcf70;
  font-weight: 600;
  font-size: 0.95rem;
  white-space: nowrap;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.6);
}
/* A value beside an item: as the game's own labels, its currency first. */
.tag.priced { display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.1rem 0.5rem 0.1rem 0.3rem; background: rgba(0, 0, 0, 0.82); font-size: 1.05rem; }
.tag img { width: 1.6rem; height: 1.6rem; object-fit: contain; }
.dot {
  display: inline-block; width: 0.55rem; height: 0.55rem; margin-right: 0.3rem; border-radius: 50%;
  background: #3ddc84; box-shadow: 0 0 4px #3ddc84; vertical-align: 0.05rem;
  animation: pulse 2s ease-in-out infinite;
}
.dot.reading { animation-duration: 0.4s; }
@keyframes pulse { 50% { opacity: 0.35; } }
.on { color: #3ddc84; font-weight: 700; }
.tag.best { color: var(--best); border-color: var(--best); box-shadow: 0 0 8px var(--best); }
.tag.muted { color: #9a9283; border-color: #3d5157; font-weight: 400; font-size: 0.85rem; }
</style>
