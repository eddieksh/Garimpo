<script setup lang="ts">
import { onMounted, onUnmounted } from "vue";
import { followSettingsTheme, followStoredTheme } from "./theme-sync";
import "@fontsource-variable/bricolage-grotesque/wght.css";
import "./theme.css";
import AppTooltip from "./components/AppTooltip.vue";
import NoteView from "./views/NoteView.vue";
import MainView from "./views/MainView.vue";
import OverlayView from "./views/OverlayView.vue";
import LabelsView from "./views/LabelsView.vue";
import OfferView from "./views/OfferView.vue";
import DockView from "./views/DockView.vue";

// The overlay window loads index.html?view=overlay, the price labels index.html?view=labels,
// the deal hunter's alert index.html?view=offer, the floating bar index.html?view=dock.
const view = new URLSearchParams(window.location.search).get("view");
const isOverlay = view === "overlay";

// Screen notes may not read the settings nor listen to app events (capabilities/notes.json).
let releaseTheme: (() => void) | undefined;
let disposed = false;
onMounted(async () => {
  if (view === "note") { releaseTheme = followStoredTheme(); return; }
  releaseTheme = await followSettingsTheme(() => disposed);
});
onUnmounted(() => { disposed = true; releaseTheme?.(); });
</script>

<template>
  <NoteView v-if="view === 'note'" />
  <LabelsView v-else-if="view === 'labels'" />
  <OfferView v-else-if="view === 'offer'" />
  <DockView v-else-if="view === 'dock'" />
  <OverlayView v-else-if="isOverlay" />
  <MainView v-else />
  <AppTooltip />
</template>

<style>
:root {
  font-family: Inter, Avenir, Helvetica, Arial, sans-serif;
  font-size: 15px;
  color: #eaf0ea;
  background-color: #101c1f;
}
body { margin: 0; }

/* Scrollbars in the app's colours. */
::-webkit-scrollbar { width: 10px; height: 10px; }
::-webkit-scrollbar-track { background: #101c1f; }
::-webkit-scrollbar-thumb { background: #2b3d42; border-radius: 5px; border: 2px solid #101c1f; }
::-webkit-scrollbar-thumb:hover { background: #46626a; }
::-webkit-scrollbar-corner { background: #101c1f; }
</style>
