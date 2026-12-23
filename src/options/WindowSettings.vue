<script setup lang="ts">
// Options → Language and window: the look, the language, when Garimpo starts and ends, and the ways
// to bring its window up.
import { onMounted, onUnmounted, ref } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { t } from "../i18n/i18n";
import { themeOf } from "../ui/theme";
import LanguagePicker from "./LanguagePicker.vue";
import { getSettings, saveSettings, type Settings } from "./settings";

const settings = ref<Settings | null>(null);
const save = async (change: Parameters<typeof saveSettings>[0]) => { settings.value = await saveSettings(change); };
const checked = (event: Event) => (event.target as HTMLInputElement).checked;

/** Kept by Windows, not by the settings (src-tauri/src/install.rs). */
const startup = ref<{ on: boolean; locked: boolean }>();
async function setStartup(event: Event) {
  const box = event.target as HTMLInputElement;
  startup.value = await invoke<{ on: boolean; locked: boolean }>("startup_set", { on: box.checked }).catch(() => startup.value);
  box.checked = !!startup.value?.on; // Windows may have said no.
}

const CORNERS = [["topLeft", "↖ Top left"], ["topRight", "Top right ↗"]] as const;
function setDelay(event: Event) {
  const seconds = (event.target as HTMLInputElement).valueAsNumber;
  if (seconds > 0) save({ hotCorner: { delayMs: 1000 * Math.min(10, Math.max(0.3, seconds)) } });
}

const listening = listen<Settings>("settings-changed", ({ payload }) => { settings.value = payload; });
onMounted(async () => {
  settings.value = await getSettings();
  startup.value = await invoke<{ on: boolean; locked: boolean }>("startup_get").catch(() => undefined);
});
onUnmounted(() => listening.then((stop) => stop(), () => {}));
</script>

<template>
  <section v-if="settings">
    <h2>{{ t("Theme") }}</h2>
    <select :value="themeOf(settings.theme)" :aria-label="t('Theme')" @change="save({ theme: ($event.target as HTMLSelectElement).value as Settings['theme'] })">
      <option value="garimpo">Garimpo</option>
      <option value="minimal">{{ t("Minimal") }}</option>
    </select>
    <p>{{ t("Changes all windows immediately. Screen note styles and item colors stay yours.") }}</p>

    <h2>{{ t("Language") }}</h2>
    <LanguagePicker />
    <p>{{ t("The game has to be in English: that is how its items are read.") }}</p>

    <h2>{{ t("Startup and window") }}</h2>
    <div v-if="startup" class="choice">
      <label><input type="checkbox" :checked="startup.on" :disabled="startup.locked" @change="setStartup" />{{ t("Start with Windows") }}</label>
      <p>{{ t(startup.locked ? "Decided in Windows: Settings → Apps → Startup." : "Garimpo waits in the tray, ready when you start the game.") }}</p>
    </div>
    <div class="choice">
      <label><input type="checkbox" :checked="settings.quitWithGame" @change="save({ quitWithGame: checked($event) })" />{{ t("Quit Garimpo when Path of Exile 2 closes") }}</label>
      <p>{{ t("After the game has run, Garimpo quits once it stays closed for 10 seconds, so a restart doesn't count.") }}</p>
    </div>
    <div class="choice">
      <label><input type="checkbox" :checked="settings.dock.enabled" @change="save({ dock: { enabled: checked($event) } })" />{{ t("Floating bar over the game") }}</label>
      <p>{{ t("Garimpo minimised on the right edge of the game: one click opens each view. Drag its logo to move it up or down.") }}</p>
      <label v-if="settings.dock.enabled" class="under"><input type="checkbox" :checked="settings.dock.folded" @change="save({ dock: { folded: checked($event) } })" />{{ t("Show only the logo; the views open when the mouse rests on it") }}</label>
    </div>
    <div class="choice">
      <label><input type="checkbox" :checked="settings.hotCorner.enabled" @change="save({ hotCorner: { enabled: checked($event) } })" />{{ t("Hot corner") }}</label>
      <p>{{ t("Keep the mouse in a corner of any screen to open Garimpo.") }}</p>
      <fieldset v-if="settings.hotCorner.enabled" class="under">
        <span role="group" :aria-label="t('Hot corner')">
          <button v-for="[corner, name] in CORNERS" :key="corner" type="button" :aria-pressed="settings.hotCorner.corner === corner" @click="save({ hotCorner: { corner } })">{{ t(name) }}</button>
        </span>
        <span>{{ t("After") }} <input type="number" min="0.3" max="10" step="0.1" :aria-label="t('After')" :value="settings.hotCorner.delayMs / 1000" @change="setDelay" /> s</span>
        <label><input type="checkbox" :checked="settings.hotCorner.inGame" @change="save({ hotCorner: { inGame: checked($event) } })" />{{ t("Also while the game is in front") }}</label>
      </fieldset>
    </div>
    <p>{{ t("You can also set a shortcut to open the window, under Shortcuts, or click the tray icon.") }}</p>
  </section>
</template>

<style scoped>
h2 { margin: 1.2rem 0 0.4rem; font-size: 1.1rem; color: #f2b84b; }
p { margin: 0.2rem 0 0; color: #9db0b0; font-size: 0.88em; }
label { display: flex; align-items: center; gap: 0.5rem; cursor: pointer; }
.choice { margin-bottom: 0.8rem; }
.choice > p, .under { margin-left: 1.7rem; }
.under { margin-top: 0.4rem; font-size: 0.92em; }
fieldset { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1.2rem; padding: 0; border: 0; }
select, input[type="number"] { padding: 0.3rem 0.5rem; font: inherit; color: #eaf0ea; background: #17262a; border: 1px solid #46626a; }
input[type="number"] { width: 4rem; }
button { padding: 0.25rem 0.8rem; font: inherit; color: #9db0b0; background: #17262a; border: 1px solid #2b3d42; cursor: pointer; }
button[aria-pressed="true"] { color: #0a1416; background: #f2b84b; border-color: #f2b84b; }
</style>
