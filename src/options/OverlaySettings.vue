<script setup lang="ts">
// How the overlay looks, and what it shows.
import { t } from "../i18n/i18n";
import { textIn } from "../ui/field";
import "./form.css";
import OneOf from "./OneOf.vue";
import OnOff from "./OnOff.vue";
import { DEFAULT_TEXT_COLORS, ITEM_SECTIONS, type ItemSection, type TextColors } from "./settings";
import { DRAGGED, useSettings } from "./use-settings";

const say = (text: string) => text;
const { settings, error, save } = useSettings();

const SLIDES = [{ of: "scale", name: say("Text size"), least: 60, most: 200 }, { of: "opacity", name: say("Background opacity"), least: 30, most: 100 }] as const;
const TOO_TALL = [{ is: true, text: say("Two columns: prefixes and suffixes side by side, to see everything") }, { is: false, text: say("One column: keep the width and scroll") }];
const PINNED = [
  { is: true, text: say("Opens another overlay: the pinned one stays, to compare items (pin the new one too to keep both)") },
  { is: false, text: say("Shows the new item in the pinned overlay") },
];
const COLORS: { of: keyof TextColors; name: string }[] = [
  { of: "currentMods", name: say("Item's modifiers") },
  { of: "possibleMods", name: say("Possible modifiers") },
  { of: "canRoll", name: say('"Can roll" titles') },
  { of: "destructive", name: say("Titles when a mod is lost") },
  { of: "priceBars", name: say("Price check bars") },
];

const percent = (share: number) => Math.round(100 * share);
function showSection(section: ItemSection, isShown: boolean) {
  const others = settings.value!.overlay.hiddenSections.filter((one) => one !== section);
  save({ overlay: { hiddenSections: isShown ? others : [...others, section] } });
}
</script>

<template>
  <section v-if="settings" class="form">
    <h2>{{ t("Overlay") }}</h2>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
    <div>
      <label v-for="{ of, name, least, most } in SLIDES" :key="of" class="slide">
        <span>{{ t(name) }}</span>
        <input type="range" :class="of" :min="least" :max="most" :value="percent(settings.overlay[of])" @input="save({ overlay: { [of]: Number(textIn($event)) / 100 } }, DRAGGED)" />
        <span>{{ percent(settings.overlay[of]) }}%</span>
      </label>
      <p>{{ t("You can also resize a pinned overlay with the mouse: the text size follows.") }}</p>
    </div>
    <OneOf :title="t('When the overlay is too tall for the game window')" :answers="TOO_TALL" :chosen="settings.overlay.twoColumns" @choose="(twoColumns) => save({ overlay: { twoColumns } })" />
    <OneOf :title="t('A new check while an overlay is pinned')" :answers="PINNED" :chosen="settings.overlay.pinnedStays" @choose="(pinnedStays) => save({ overlay: { pinnedStays } })" />
    <fieldset>
      <legend>{{ t("Text colours") }}</legend>
      <div class="line">
        <label v-for="{ of, name } in COLORS" :key="of" :style="{ color: settings.textColors[of] }"><input type="color" :value="settings.textColors[of]" @input="save({ textColors: { [of]: textIn($event) } }, DRAGGED)" />{{ t(name) }}</label>
        <button type="button" class="usual" @click="save({ textColors: DEFAULT_TEXT_COLORS })">{{ t("Default colours") }}</button>
      </div>
      <OnOff :title="t('Strike through the modifiers a currency would remove')" :on="settings.overlay.strikeRemoved" @turn="(strikeRemoved) => save({ overlay: { strikeRemoved } })" />
      <p>{{ t("In the overlay and the main window.") }}</p>
    </fieldset>
    <fieldset>
      <legend>{{ t("Shown in the overlay") }}</legend>
      <OnOff v-for="{ id, name } in ITEM_SECTIONS" :key="id" :title="t(name)" :on="!settings.overlay.hiddenSections.includes(id)" @turn="(isShown) => showSection(id, isShown)" />
      <p>{{ t("The main window always shows everything.") }}</p>
    </fieldset>
  </section>
</template>
