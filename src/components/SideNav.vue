<script setup lang="ts">
// The main window's navigation: every view, always one click away. Icons alone in a narrow window.
import { onMounted, onUnmounted, ref } from "vue";
import AppIcon from "./AppIcon.vue";
import type { IconName } from "../icons";
import { t } from "../i18n";

export type Place = "home" | "hunter" | "market" | "profit" | "item" | "wealth" | "notepad" | "help" | "options";
defineProps<{ place: Place; hunting: boolean; update: boolean }>();
defineEmits<{ go: [Place] }>();

const TOP: { id: Place; icon: IconName; name: string }[] = [
  { id: "home", icon: "house", name: "Home" },
  { id: "hunter", icon: "crosshair", name: "Hunter" },
  { id: "market", icon: "trending-up", name: "Market" },
  { id: "profit", icon: "coins", name: "Craft profit" },
  { id: "item", icon: "search", name: "Item" },
  { id: "wealth", icon: "vault", name: "Wealth" },
  { id: "notepad", icon: "notebook-pen", name: "Notepad" },
];
const BOTTOM: typeof TOP = [
  { id: "help", icon: "circle-question-mark", name: "Help" },
  { id: "options", icon: "settings", name: "Options" },
];

/** Icons alone: each then needs its name on hover. Same width as in the styles below. */
const query = typeof matchMedia === "undefined" ? undefined : matchMedia("(max-width: 760px)");
const narrow = ref(!!query?.matches);
const resized = () => (narrow.value = !!query?.matches);
onMounted(() => query?.addEventListener("change", resized));
onUnmounted(() => query?.removeEventListener("change", resized));
</script>

<template>
  <nav class="side" :aria-label="t('Views')">
    <template v-for="(group, i) in [TOP, BOTTOM]" :key="i">
      <button v-for="p in group" :key="p.id" :class="{ on: place === p.id, first: i && p === group[0] }" :aria-current="place === p.id ? 'page' : undefined" :aria-label="t(p.name)" :title="narrow ? t(p.name) : undefined" @click="$emit('go', p.id)">
        <AppIcon :name="p.icon" />
        <span class="name">{{ t(p.name) }}</span>
        <span v-if="p.id === 'hunter' && hunting" class="dot" :title="t('Watching')"></span>
        <span v-if="p.id === 'options' && update" class="dot gold" :title="t('New version')"></span>
      </button>
    </template>
  </nav>
</template>

<style scoped>
.side { flex: none; width: 12.5rem; box-sizing: border-box; display: flex; flex-direction: column; gap: 0.15rem; padding: 0.8rem 0.6rem; background: #0c181b; overflow-y: auto; }
button {
  display: flex; align-items: center; gap: 0.7rem; padding: 0.5rem 0.7rem; text-align: left;
  font: inherit; color: #9db0b0; background: none; border: none; cursor: pointer;
}
button:hover { color: #eaf0ea; background: #142528; }
button.on { color: #eaf0ea; background: #20363b; font-weight: 600; }
button.on svg { color: #f2b84b; }
button.first { margin-top: auto; }
svg { flex: none; width: 1.15rem; height: 1.15rem; }
.name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dot { flex: none; width: 0.5rem; height: 0.5rem; margin-left: auto; border-radius: 50%; background: #6fd08c; }
.dot.gold { background: #f2b84b; }
@media (max-width: 760px) {
  .side { width: auto; padding: 0.6rem 0.35rem; }
  .name { display: none; }
  button { position: relative; justify-content: center; padding: 0.6rem; }
  .dot { position: absolute; top: 0.35rem; right: 0.35rem; }
}
</style>
