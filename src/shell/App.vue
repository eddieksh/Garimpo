<script setup lang="ts">
// The same page serves every window: "?view=" says which one it is (src-tauri/tauri.conf.json).
import { onUnmounted, type Component } from "vue";
import "@fontsource-variable/bricolage-grotesque/wght.css";
import LabelsView from "../ground/LabelsView.vue";
import OfferView from "../hunter/OfferView.vue";
import NoteView from "../notes/NoteView.vue";
import OverlayView from "../overlay/OverlayView.vue";
import AppTooltip from "../ui/AppTooltip.vue";
import { followSettingsTheme, followStoredTheme } from "../ui/theme";
import "../ui/theme.css";
import DockView from "./DockView.vue";
import MainView from "./MainView.vue";

const VIEWS: Record<string, Component> = { overlay: OverlayView, labels: LabelsView, offer: OfferView, dock: DockView, note: NoteView };
const view = new URLSearchParams(location.search).get("view") ?? "";

// A note holds what the user wrote, and nothing else: it may not read the settings (capabilities/notes.json).
const following = Promise.resolve(view === "note" ? followStoredTheme() : followSettingsTheme());
onUnmounted(() => following.then((stop) => stop(), () => {}));
</script>

<template>
  <component :is="VIEWS[view] ?? MainView" />
  <AppTooltip />
</template>

<style>
:root { font: 15px/normal Inter, "Segoe UI", system-ui, sans-serif; color: #eaf0ea; background: #101c1f; scrollbar-color: #46626a #101c1f; scrollbar-width: thin; }
body { margin: 0; }
</style>
