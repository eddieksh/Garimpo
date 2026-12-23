<!-- Lucide icons: ISC / Feather MIT; see public/lucide-LICENSE.txt. -->
<script setup lang="ts">
import AppIcon from "../ui/AppIcon.vue";
// Title bar of the main window, which has no system frame (decorations: false).
// Dragging the bar moves the window; double-clicking it maximises.
import { closeOptionsWindow, onOutsideFocus } from "../options/options-window";
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getVersion } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";
import LanguagePicker from "../options/LanguagePicker.vue";
import icon from "../assets/garimpo.svg";
import { t } from "../i18n/i18n";
import { invoke } from "@tauri-apps/api/core";

// backOpen: options or help opened from the overlay's buttons; the back arrow returns to it.
const props = defineProps<{ backOpen?: boolean; playedPending?: boolean }>();
const emit = defineEmits<{ back: []; closing: []; abandonPlayed: []; pinned: [on: boolean] }>();

const edition = __EDITION__;
const version = ref("");
/** "Beta 1.2.3" on the beta branch, "1.2.3" on main; whichever part is missing is left out. */
const release = computed(() => [edition, version.value].filter(Boolean).join(" "));
onMounted(async () => {
  try {
    version.value = await getVersion();
  } catch {
    // The browser demo has no application version.
  }
});
const showWhatsNew = () => window.dispatchEvent(new Event("show-whats-new"));
const win = () => getCurrentWindow();
/** Pinned: the window stays above the game (and every other window) until unpinned. */
const pinned = ref(false);
watch(pinned, (on) => emit("pinned", on));
async function togglePin() {
  pinned.value = !pinned.value;
  await win().setAlwaysOnTop(pinned.value);
}
// Over the game: into the floating bar (tray.rs).
const minimize = () => { emit("abandonPlayed"); return invoke("minimize_main_window"); };
const toggleMaximize = () => win().toggleMaximize();
// Closing hides the window to the tray (handled in tray.rs): it comes back unpinned.
async function unpin() {
  if (!pinned.value) return;
  pinned.value = false;
  await win().setAlwaysOnTop(false);
}
async function close() {
  await closeOptionsWindow(() => emit("closing"), unpin, () => win().close());
}
let unlistenGame: UnlistenFn | undefined;
onMounted(async () => {
  unlistenGame = await listen("outside-focused", () => {
    // Ignore a queued notification once this webview has already regained focus.
    if (document.hasFocus()) return;
    // /played temporarily gives the game focus; preserve Wealth and its result.
    if (props.playedPending) {
      invoke("send_played", { windowAction: "hide" }).catch(() => {});
      return;
    }
    onOutsideFocus(pinned.value, close);
  });
});
onUnmounted(() => unlistenGame?.());
</script>

<template>
  <header class="titlebar" data-tauri-drag-region>
    <img :src="icon" alt="" class="icon" data-tauri-drag-region />
    <div class="title" data-tauri-drag-region><span class="brand" data-tauri-drag-region>Garimpo</span><template v-if="release"><button
      type="button"
      class="release"
      :class="{ edition }"
      :title="t('What\'s new')"
      :aria-label="t('What\'s new')"
      @click="showWhatsNew"
    >{{ release }}</button></template><LanguagePicker compact /></div>
    <div class="buttons">
      <button
        v-if="backOpen"
        class="back on"
        :title="t('Back')"
        :aria-label="t('Back')"
        @click="$emit('back')"
      >
        <AppIcon name="chevron-left"/>
      </button>
      <button
        class="pin"
        :class="{ on: pinned }"
        :title="t(pinned ? 'Unpin (other windows can cover it again)' : 'Pin: keep this window above the game')"
        :aria-label="t('Pin')"
        @click="togglePin"
      >
        <AppIcon :name="pinned ? 'pin-off' : 'pin'" class="big"/>
      </button>
      <button :title="t('Minimize')" :aria-label="t('Minimize')" @click="minimize">
        <AppIcon name="minus"/>
      </button>
      <button :title="t('Maximize')" :aria-label="t('Maximize')" @click="toggleMaximize">
        <AppIcon name="maximize"/>
      </button>
      <button class="close" :title="t('Close to the tray')" :aria-label="t('Close')" @click="close">
        <AppIcon name="x"/>
      </button>
    </div>
  </header>
</template>

<style scoped>
button.release {
  display: inline; width: auto; height: auto; padding: 0 0.15em; margin: 0 -0.15em;
  font: inherit; letter-spacing: inherit; color: inherit; border-radius: 3px;
  white-space: nowrap;
}
button.release.edition { color: #6fd08c; }
button.release:hover { background: #203236; }
button.release:focus-visible { outline: 1px solid currentColor; outline-offset: 2px; }
.titlebar {
  display: flex; align-items: center; gap: 0.5rem; height: 2.7rem; flex: none;
  padding-left: 0.7rem; background: #0c181b; user-select: none;
}
.icon { width: 1.5rem; height: 1.5rem; }
.title { display: flex; align-items: center; gap: .35rem; flex: 1; color: #84989a; font-size: 0.85rem; }
.brand { color: #eaf0ea; font-size: 1.1rem; }
.buttons { display: flex; height: 100%; }
button {
  width: 2.9rem; height: 100%; display: flex; align-items: center; justify-content: center;
  background: none; border: none; color: #9db0b0; cursor: pointer;
}
button:hover { background: #203236; color: #eaf0ea; }
button.close:hover { background: #b3302a; color: #fff; }
.back.on { color: #f2b84b; }
button.pin.on { color: #6fd08c; }
button.pin.on svg { fill: none; }
svg.lucide-icon { width: 0.75rem; height: 0.75rem; fill: none; stroke: currentColor; stroke-width: 2; }
svg.big { width: 1.05rem; height: 1.05rem; }
</style>
