<script setup lang="ts">
// Features still being tested (marked beta).
import { onMounted, onUnmounted, ref } from "vue";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getSettings, saveSettings, type Settings } from "./settings";
import type { Changes } from "./changes";
import { t } from "../i18n/i18n";

const settings = ref<Settings | null>(null);

async function toggleChances() {
  if (!settings.value) return;
  settings.value = await saveSettings({ showChances: !settings.value.showChances });
}

async function setGroundOnAlt() {
  if (settings.value) settings.value = await saveSettings({ groundOnAlt: !settings.value.groundOnAlt });
}
async function toggleScreenRead() {
  if (!settings.value) return;
  settings.value = await saveSettings({ screenRead: !settings.value.screenRead });
}

async function setBest(patch: Changes<Settings>) {
  if (!settings.value) return;
  settings.value = await saveSettings(patch);
}

let unlisten: UnlistenFn | undefined;
onMounted(async () => {
  settings.value = await getSettings();
  unlisten = await listen<Settings>("settings-changed", ({ payload }) => (settings.value = payload));
});
onUnmounted(() => unlisten?.());
</script>

<template>
  <p class="help">{{ t("Named Skill/Support rewards may have no poe.ninja economy quote. Their level, quality and sockets affect trade prices. Copy the obtained gem and use Price check for a matching trade search; no trade searches are sent automatically for OCR reward rows.") }}</p>
  <section v-if="settings" class="experimental">
    <h2>{{ t("Experimental") }} <span class="badge">{{ t("beta") }}</span></h2>
    <label class="check">
      <input type="checkbox" :checked="settings.showChances" @change="toggleChances" />
      <span>
        <span class="name">{{ t("Show the chance of each possible mod") }}</span>
        <span class="help">{{
          t(
            "From the spawn weights published by poe2db. The chance is for one modifier added by each picked currency (or by any currency when none is picked). Approximate: some modifiers have no known weight, and the game may have changed.",
          )
        }}</span>
      </span>
    </label>
    <label class="check">
      <input type="checkbox" :checked="settings.screenRead" @change="toggleScreenRead" />
      <span>
        <span class="name">{{ t("Read the screen ({key})", { key: settings.shortcuts.screenRead?.label || t("Not set") }) }}</span>
        <span class="help">{{
          t(
            "For what can't be copied. On the Well of Souls: the tier of each option, for the last item you checked. On the Runeshape tome: the price of each rune beside its line, until you press a key, click or scroll (10 seconds at most). Garimpo reads the screen with Windows' text recognition only when you press the key, and sends nothing to the game. Turned off, the key goes back to the game.",
          )
        }}</span>
      </span>
    </label>
    <label class="check sub" :class="{ off: !settings.screenRead }">
      <input type="checkbox" :checked="settings.groundOnAlt" :disabled="!settings.screenRead" @change="setGroundOnAlt" />
      <span>
        <span class="name">{{ t("Value of the items on the ground when their names show (Alt)") }}</span>
        <span class="help">{{ t("Pressing Alt, which shows the items' names, also reads them once and puts the value of currency, uniques and exceptional bases beside them: in Exalted and Chaos Orbs, or in Divine Orbs from two up. The lowest price asked is searched on the trade site, a few items at a time. When you move or click, the values go on for 10 seconds as a list at the right of the screen.") }}</span>
      </span>
    </label>
    <p class="help">{{ t("Each screen read needs its own key press. The labels hide as soon as you press a key, click or scroll, when you leave the game, and after 10 seconds at most. Press the shortcut again to read the page again.") }}</p>
    <label class="check sub" :class="{ off: !settings.screenRead }">
      <input type="checkbox" :checked="settings.screenReadBest" :disabled="!settings.screenRead" @change="setBest({ screenReadBest: !settings.screenReadBest })" />
      <span>
        <span class="name"
          >{{ t("Highlight the most expensive line") }}
          <input
            type="color"
            class="color"
            :value="settings.screenReadBestColor || '#6fd08c'"
            :disabled="!settings.screenRead || !settings.screenReadBest"
            :title="t('Colour of the highlight')"
            @click.stop
            @change="setBest({ screenReadBestColor: ($event.target as HTMLInputElement).value })"
        /></span>
        <span class="help">{{ t("Its price label is drawn in this colour, so the best reward of a list (tome, stash tab…) shows at a glance.") }}</span>
      </span>
    </label>
  </section>
</template>

<style scoped>
.experimental { margin-top: 1.2rem; }
h2 { font-size: 1.1rem; color: #f2b84b; margin: 0 0 0.4rem; }
.badge {
  font-size: 0.65em; vertical-align: middle; padding: 0.05em 0.45em; border-radius: 3px;
  color: #101c1f; background: #e0a84a; text-transform: uppercase; letter-spacing: 0.05em;
}
.check + .check { margin-top: 0.6rem; }
.check { display: flex; align-items: flex-start; gap: 0.5rem; cursor: pointer; }
.check input { margin-top: 0.25rem; }
.check.sub { margin-left: 1.6rem; }
.interval { margin: 0.4rem 0 0 3.2rem; color: #eaf0ea; }
.interval input { width: 4.5em; margin: 0 0.3em; background: #17262a; color: #eaf0ea; border: 1px solid #2b3d42; border-radius: 4px; padding: 0.1rem 0.3rem; }
.color { width: 2.2em; height: 1.4em; margin-left: 0.4em; padding: 0; border: 1px solid #2b3d42; background: none; vertical-align: middle; cursor: pointer; }
.check.off { opacity: 0.5; cursor: default; }
.name { display: block; color: #eaf0ea; }
.help { display: block; color: #84989a; font-size: 0.85em; max-width: 42rem; }
</style>
