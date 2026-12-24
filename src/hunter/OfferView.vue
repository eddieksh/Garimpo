<script setup lang="ts">
// The deal hunter's alert, over the game. The mouse goes through it and it never takes the focus:
// only the user's keys act (hotkeys.rs), and hunter.rs decides what is shown.
import { onMounted, onUnmounted, ref } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getSettings, type Settings } from "../options/settings";
import { applyLanguage, t } from "../i18n/i18n";
import { tripError } from "../trade/listing";

interface View {
  offer: { id: string; title: string; detail: string; price: string; market: string; off: string; alert?: boolean } | null;
  note: string | null;
  waiting: number;
  buyKey: string;
  dismissKey: string;
}
const view = ref<View | null>(null);
const unlisten: UnlistenFn[] = [];
onMounted(async () => {
  document.documentElement.classList.add("labels");
  applyLanguage((await getSettings().catch(() => null))?.language);
  unlisten.push(await listen<Settings>("settings-changed", ({ payload }) => applyLanguage(payload.language)));
  unlisten.push(await listen<View>("hunter-offer", ({ payload }) => (view.value = payload)));
  view.value ??= await invoke<View>("hunter_current");
});
onUnmounted(() => unlisten.forEach((release) => release()));
</script>

<template>
  <div v-if="view?.offer" :key="view.offer.id" class="offer">
    <div class="top"><strong class="title">{{ view.offer.title }}</strong><span v-if="view.offer.off" class="off">{{ view.offer.off }}</span></div>
    <div class="detail">{{ t(view.offer.detail) }}</div>
    <div class="price"><strong>{{ view.offer.price }}</strong><span v-if="view.offer.market"> {{ t("market: {price}", { price: view.offer.market }) }}</span></div>
    <div class="keys"><template v-if="!view.offer.alert"><kbd>{{ view.buyKey }}</kbd> {{ t("go to the hideout") }} </template><kbd>{{ view.dismissKey }}</kbd> {{ t("put away") }}<span v-if="view.waiting" class="waiting">+{{ view.waiting }}</span></div>
  </div>
  <div v-else-if="view?.note" class="offer note">{{ tripError(view.note) }}</div>
</template>

<style>
html.labels, html.labels body { background: transparent !important; overflow: hidden; }
</style>
<style scoped>
.offer { box-sizing: border-box; width: 100vw; height: 100vh; padding: .55rem .9rem; display: flex; flex-direction: column; justify-content: space-between; background: rgba(13, 24, 27, .96); border: 2px solid #f2b84b; border-radius: 10px; color: #eaf0ea; animation: in .18s ease-out; }
.top { display: flex; align-items: baseline; gap: .6rem; }
.title { flex: 1; min-width: 0; color: #e8a55c; font-size: 1.25rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.off { color: #0a1416; background: #6fd08c; border-radius: 3px; padding: 0 .45rem; font-weight: 700; }
.detail { color: #9db0b0; font-size: .85rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.price strong { color: #6fd08c; font-size: 1.15rem; }
.price span { margin-left: .5rem; color: #9db0b0; }
.keys { font-size: .9rem; white-space: nowrap; }
kbd { display: inline-block; border: 1px solid #f2b84b; border-radius: 3px; padding: 0 .4rem; color: #f2b84b; font: inherit; font-weight: 700; }
kbd:not(:first-child) { margin-left: .8rem; }
.waiting { float: right; color: #f0a65a; }
.note { justify-content: center; border-color: #e0574a; color: #ff8a7e; }
@keyframes in { from { opacity: 0; transform: translateY(-8px); } }
@media (prefers-reduced-motion: reduce) { .offer { animation: none; } }
</style>
