// The settings on a page: as they are, whoever changes them, and with what the user does there shown before it is saved.

import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { onMounted, onUnmounted, ref } from "vue";
import { applyChanges, type Changes } from "./changes";
import { getSettings, saveSettings, type Settings } from "./settings";

export function useSettings() {
  const settings = ref<Settings>();
  let stop: UnlistenFn | undefined;
  onMounted(async () => {
    stop = await listen<Settings>("settings-changed", ({ payload }) => { settings.value = payload; });
    settings.value = await getSettings();
  });
  onUnmounted(() => stop?.());

  async function save(changes: Changes<Settings>) {
    if (settings.value) settings.value = applyChanges(settings.value, changes);
    settings.value = await saveSettings(changes);
  }
  return { settings, save };
}
