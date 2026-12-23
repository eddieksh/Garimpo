<script setup lang="ts">
// The window of the labels, which covers the game and lets the mouse through. labels.rs decides when they
// go; here they are only drawn, beside what they are of or, once the player went on, as a list at the side.
import { computed, onMounted, onUnmounted, ref } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import PriceAmounts from "../market/PriceAmounts.vue";
import { getSettings, type Settings } from "../options/settings";
import type { Label } from "./labels";

/** More would cover the game. */
const LIST_LENGTH = 8;

const labels = ref<Label[]>([]);
const atTheSide = ref(false);
/** Each thing once, its tooltip being read too; those worth something first. */
const list = computed(() => {
  const byName = new Map([...labels.value].reverse().map((label) => [label.name, label]));
  const once = labels.value.filter((label) => label.name && byName.get(label.name) === label);
  return [...once.filter(({ muted }) => !muted), ...once.filter(({ muted }) => muted)].slice(0, LIST_LENGTH);
});

const settings = ref<Settings | null>(null);
function follow(now: Settings | null) {
  settings.value = now;
  if (now?.screenRead) return;
  labels.value = [];
  invoke("hide_labels").catch(() => {});
}
const looks = computed(() => ({
  "--best": settings.value?.screenReadBestColor || "#2fd6a6",
  // Level with the floating bar, but never so low that the list goes past the bottom.
  "--list-top": `${Math.min(settings.value?.dock?.top ?? 0.27, 0.6) * 100}%`,
}));

/** The screen's pixels are smaller than the page's when Windows enlarges things. */
const px = (pixels: number) => `${pixels / (window.devicePixelRatio || 1)}px`;
const place = ({ x, y, height }: Label) => ({ "--x": `calc(${px(x)} + 10px)`, top: px(y + height / 2) });

const listening: UnlistenFn[] = [];
onMounted(async () => {
  document.documentElement.classList.add("labels");
  follow(await getSettings().catch(() => null));
  listening.push(
    await listen<Settings>("settings-changed", ({ payload }) => follow(payload)),
    await listen<{ labels: Label[]; list: boolean }>("labels", ({ payload }) => {
      if (!settings.value?.screenRead) return;
      labels.value = payload.labels;
      atTheSide.value = payload.list;
    }),
  );
});
onUnmounted(() => listening.forEach((stop) => stop()));
</script>

<template>
  <div class="over-the-game" :style="looks">
    <ul v-if="atTheSide && list.length">
      <li v-for="label in list" :key="label.name" :class="{ muted: label.muted, best: label.best }">
        <span class="name">{{ label.name }}</span>
        <span v-if="label.text" class="text">{{ label.text }}</span>
        <PriceAmounts v-if="label.prices.length" :prices="label.prices" />
      </li>
    </ul>
    <template v-else>
      <p v-for="(label, i) in labels" :key="i" :class="{ muted: label.muted, best: label.best, priced: label.prices.length }" :style="place(label)">
        <span v-if="label.text">{{ label.text }}</span>
        <PriceAmounts v-if="label.prices.length" :prices="label.prices" />
      </p>
    </template>
  </div>
</template>

<style>
html.labels, html.labels body { background: transparent !important; overflow: hidden; }
</style>

<style scoped>
.over-the-game { position: fixed; inset: 0; pointer-events: none; color: #ffcf70; font-weight: 600; white-space: nowrap; }
p, li { display: flex; align-items: center; }
p {
  position: absolute; left: var(--x); margin: 0; gap: 0.3rem; padding: 0.1rem 0.45rem; border: 1px solid #6b5a2e; border-radius: 4px;
  background: #0d181beb; box-shadow: 0 2px 6px #0009; font-size: 0.95rem;
  /* Back within the screen, where it would go past its right side. */
  transform: translate(min(0px, calc(100vw - 100% - 4px - var(--x))), -50%);
}
/* As dark as the game's own names. */
p.priced { background: #000000d1; font-size: 1.05rem; }
p.muted { border-color: #3d5157; color: #9a9283; font-size: 0.85rem; font-weight: 400; }
p.best { border-color: var(--best); box-shadow: 0 0 8px var(--best); }
.best { color: var(--best); }
ul {
  position: absolute; top: var(--list-top); right: 52px; margin: 0; padding: 0.35rem 0.7rem; list-style: none;
  border: 1px solid #2b3d42; border-radius: 10px; background: #0c181beb;
}
li { gap: 0.45rem; padding: 0.15rem 0; }
.name { margin-right: auto; padding-right: 0.8rem; color: #eaf0ea; font-weight: 500; }
li.muted .text { color: #9a9283; font-weight: 400; }
</style>
