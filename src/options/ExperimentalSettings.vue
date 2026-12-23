<script setup lang="ts">
// What is still being tried out: the chances of modifiers, and reading the screen.
import { computed } from "vue";
import { t } from "../i18n/i18n";
import { textIn } from "../ui/field";
import "./form.css";
import OnOff from "./OnOff.vue";
import { useSettings } from "./use-settings";

const USUAL_COLOR = "#6fd08c";
const { settings, error, save } = useSettings();
const key = computed(() => settings.value?.shortcuts.screenRead?.label || t("Not set"));
</script>

<template>
  <section v-if="settings" class="form">
    <h2>{{ t("Experimental") }}</h2>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
    <OnOff :title="t('Show the chance of each possible mod')" :on="settings.showChances" @turn="(showChances) => save({ showChances })">
      <p>{{ t("From the spawn weights published by poe2db. The chance is for one modifier added by each picked currency (or by any currency when none is picked). Approximate: some modifiers have no known weight, and the game may have changed.") }}</p>
    </OnOff>
    <OnOff :title="t('Read the screen ({key})', { key })" :on="settings.screenRead" @turn="(screenRead) => save({ screenRead })">
      <p>{{ t("For what can't be copied. On the Well of Souls: the tier of each option, for the last item you checked. On the Runeshape tome: the price of each rune beside its line, until you press a key, click or scroll (10 seconds at most). Garimpo reads the screen with Windows' text recognition only when you press the key, and sends nothing to the game. Turned off, the key goes back to the game.") }}</p>
      <p>{{ t("Each screen read needs its own key press. The labels hide as soon as you press a key, click or scroll, when you leave the game, and after 10 seconds at most. Press the shortcut again to read the page again.") }}</p>
      <OnOff :title="t('Value of the items on the ground when their names show (Alt)')" :on="settings.groundOnAlt" :disabled="!settings.screenRead" @turn="(groundOnAlt) => save({ groundOnAlt })">
        <p>{{ t("Pressing Alt, which shows the items' names, also reads them once and puts the value of currency, uniques and exceptional bases beside them: in Exalted and Chaos Orbs, or in Divine Orbs from two up. The lowest price asked is searched on the trade site, a few items at a time. When you move or click, the values go on for 10 seconds as a list at the right of the screen.") }}</p>
      </OnOff>
      <OnOff :title="t('Highlight the most expensive line')" :on="settings.screenReadBest" :disabled="!settings.screenRead" @turn="(screenReadBest) => save({ screenReadBest })">
        <label><input type="color" :value="settings.screenReadBestColor || USUAL_COLOR" :disabled="!settings.screenRead || !settings.screenReadBest" @change="save({ screenReadBestColor: textIn($event) })" />{{ t("Colour of the highlight") }}</label>
        <p>{{ t("Its price label is drawn in this colour, so the best reward of a list (tome, stash tab…) shows at a glance.") }}</p>
      </OnOff>
      <p>{{ t("Named Skill/Support rewards may have no poe.ninja economy quote. Their level, quality and sockets affect trade prices. Copy the obtained gem and use Price check for a matching trade search; no trade searches are sent automatically for OCR reward rows.") }}</p>
    </OnOff>
  </section>
</template>
