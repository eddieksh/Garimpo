<script setup lang="ts">
// The main window's own frame: Windows draws none (decorations: false).
import { onMounted, onUnmounted, ref } from "vue";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import logo from "../assets/garimpo.svg";
import { t } from "../i18n/i18n";
import LanguagePicker from "../options/LanguagePicker.vue";
import AppIcon from "../ui/AppIcon.vue";

const props = defineProps<{
  /** The overlay opened this window, and can be gone back to. */
  backOpen?: boolean;
  /** /played was sent from Wealth: the game is in front for a moment, to answer. */
  playedPending?: boolean;
}>();
const emit = defineEmits<{ back: []; closing: []; abandonPlayed: []; pinned: [on: boolean] }>();

const version = ref("");
const pinned = ref(false);
const tellNews = () => window.dispatchEvent(new Event("show-whats-new"));

async function pin(on: boolean) {
  if (on === pinned.value) return;
  pinned.value = on;
  emit("pinned", on);
  await getCurrentWindow().setAlwaysOnTop(on);
}
function minimize() {
  emit("abandonPlayed");
  invoke("minimize_main_window").catch(() => {});
}
/** Into the tray (src-tauri/src/tray.rs). `closing` first: it forgets the overlay, which would open again. */
async function close() {
  emit("closing");
  await pin(false);
  await getCurrentWindow().close();
}
/** Another window came in front. This one is meant to be over the game, or away. */
function onLeft() {
  // Told late, with the focus back already.
  if (document.hasFocus()) return;
  if (props.playedPending) invoke("send_played", { windowAction: "hide" }).catch(() => {});
  else if (!pinned.value) close().catch(() => {});
}

const listening = listen("outside-focused", onLeft);
onMounted(async () => { version.value = await getVersion().catch(() => ""); });
onUnmounted(() => listening.then((stop) => stop(), () => {}));
</script>

<template>
  <header class="titlebar" data-tauri-drag-region>
    <img :src="logo" alt="" data-tauri-drag-region />
    <span class="brand" data-tauri-drag-region>Garimpo</span>
    <button v-if="version" type="button" class="version" :title="t('What\'s new')" @click="tellNews">{{ version }}</button>
    <LanguagePicker compact />
    <div class="buttons">
      <button v-if="backOpen" type="button" class="lit" :title="t('Back')" :aria-label="t('Back')" @click="emit('back')"><AppIcon name="chevron-left" /></button>
      <button type="button" :class="{ lit: pinned }" :aria-pressed="pinned" :title="t(pinned ? 'Unpin (other windows can cover it again)' : 'Pin: keep this window above the game')" :aria-label="t('Pin')" @click="pin(!pinned)">
        <AppIcon :name="pinned ? 'pin-off' : 'pin'" />
      </button>
      <button type="button" :title="t('Minimize')" :aria-label="t('Minimize')" @click="minimize"><AppIcon name="minus" /></button>
      <button type="button" :title="t('Maximize')" :aria-label="t('Maximize')" @click="getCurrentWindow().toggleMaximize()"><AppIcon name="maximize" /></button>
      <button type="button" class="close" :title="t('Close to the tray')" :aria-label="t('Close')" @click="close"><AppIcon name="x" /></button>
    </div>
  </header>
</template>

<style scoped>
.titlebar { flex: none; display: flex; align-items: center; gap: 0.5rem; height: 2.6rem; padding-left: 0.75rem; background: #0a1416; user-select: none; }
img { width: 1.5rem; height: 1.5rem; }
.brand { font-size: 1.1rem; color: #eaf0ea; }
button { font: inherit; color: #9db0b0; background: none; border: 0; cursor: pointer; }
.version { padding: 0.1rem 0.4rem; font-size: 0.85rem; }
.buttons { display: flex; align-self: stretch; margin-left: auto; }
.buttons button { width: 2.8rem; }
button:hover { color: #eaf0ea; background: #203236; }
.buttons .lit { color: #f2b84b; }
.buttons .close:hover { color: #fff; background: #b3302a; }
button:focus-visible { outline: 2px solid #f2b84b; outline-offset: -3px; }
</style>
