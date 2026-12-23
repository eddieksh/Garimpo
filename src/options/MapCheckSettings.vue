<script setup lang="ts">
// The modifiers of waystones and tablets, each with what it means to the build: the same marks as in the overlay.
import { computed, ref } from "vue";
import { modData } from "../data/mod-data";
import { t } from "../i18n/i18n";
import { activeProfile, mapModTexts, MARKS, markCount, markOf, withMark, withProfile, type Mark } from "../maps/map-check";
import { remembered } from "../shell/remembered";
import ConfirmStrip from "../ui/ConfirmStrip.vue";
import { textIn } from "../ui/field";
import "./form.css";
import OnOff from "./OnOff.vue";
import { plain } from "./option-search";
import ProfilePicker from "./ProfilePicker.vue";
import { useSettings } from "./use-settings";

const say = (text: string) => text;
const SIGNS: Record<Mark, { sign: string; means: string }> = {
  brick: { sign: "⛔", means: say("Brick: can't run it with this build") },
  danger: { sign: "⚠", means: say("Dangerous") },
  wanted: { sign: "★", means: say("Wanted") },
};
const KINDS = [{ id: "waystone", title: say("Waystones") }, { id: "tablet", title: say("Tablets") }] as const;

const { settings, error, save, saveBuilds } = useSettings();
const check = computed(() => settings.value!.mapCheck);
const profile = computed(() => activeProfile(check.value));
const set = (key: string, mark: Mark) => saveBuilds(withProfile(check.value, withMark(profile.value, key, markOf(profile.value, key) === mark ? undefined : mark)));

const search = remembered("maps.search", "");
const isMarkedOnly = remembered("maps.onlyMarked", false);
const kinds = computed(() => {
  const words = plain(search.value).split(/\s+/);
  const found = mapModTexts(modData)
    .map((mod) => ({ ...mod, mark: markOf(profile.value, mod.key) }))
    .filter(({ key, text, mark }) => (mark || !isMarkedOnly.value) && words.every((word) => plain(text).includes(word) || key.includes(word)));
  return KINDS.map((kind) => ({ ...kind, mods: found.filter(({ group }) => group === kind.id) })).filter(({ mods }) => mods.length);
});

const isClearing = ref(false);
function clear() {
  isClearing.value = false;
  saveBuilds(withProfile(check.value, { ...profile.value, brick: [], danger: [], wanted: [] }));
}
</script>

<template>
  <section v-if="settings" class="form">
    <h2>{{ t("Map check") }}</h2>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
    <OnOff :title="t('Show the map check for waystones and tablets')" :on="check.enabled" @turn="(enabled) => save({ mapCheck: { enabled } })">
      <p>{{ t("With the mod check shortcut, a waystone or tablet opens on its map check: bricks (can't run it) in red, dangerous modifiers in orange, wanted ones in green. Tabs switch to crafting or price. Click a modifier in the overlay, or here, to mark it.") }}</p>
    </OnOff>
    <template v-if="check.enabled">
      <div class="line">
        <ProfilePicker :label="t('Profile')" :check="check" @pick="(active) => save({ mapCheck: { active } })" />
        <p>{{ t("Create, copy or rename profiles in Build profiles.") }}</p>
      </div>
      <div class="line">
        <input type="search" class="search" :value="search" :placeholder="t('Search a modifier…')" :aria-label="t('Search a modifier…')" @input="search = textIn($event)" />
        <label><input type="checkbox" class="marked-only" :checked="isMarkedOnly" @change="isMarkedOnly = !isMarkedOnly" />{{ t("Only marked") }}</label>
        <span v-for="mark in MARKS" :key="mark" :title="t(SIGNS[mark].means)">{{ SIGNS[mark].sign }} {{ profile[mark]?.length ?? 0 }}</span>
        <button type="button" class="clear" :disabled="!markCount(profile)" @click="isClearing = true">{{ t("Clear marks") }}</button>
      </div>
      <ConfirmStrip v-if="isClearing" :question="t('Clear every mark of “{name}”?', { name: profile.name })" :action="t('Clear marks')" @yes="clear" @no="isClearing = false" />
      <template v-for="{ id, title, mods } in kinds" :key="id">
        <h3>{{ t(title) }}</h3>
        <ul>
          <li v-for="{ key, text, mark } in mods" :key="key" :class="mark">
            <button v-for="one in MARKS" :key="one" type="button" class="mark" :class="one" :title="t(SIGNS[one].means)" :aria-label="t(SIGNS[one].means)" :aria-pressed="mark === one" @click="set(key, one)">{{ SIGNS[one].sign }}</button>
            <span>{{ text }}</span>
          </li>
        </ul>
      </template>
      <p v-if="!kinds.length">{{ t("No modifier matches.") }}</p>
    </template>
  </section>
</template>

<style scoped>
.search { width: 16rem; }
.line > span { color: #9db0b0; }
ul { display: grid; gap: 2px; margin: 0; padding: 0; list-style: none; }
li { display: flex; align-items: center; gap: 0.25rem; padding: 0.1rem 0.4rem 0.1rem 0; border-radius: 4px; color: #c0cdca; }
li > span { margin-left: 0.4rem; }
.form .mark { flex: none; width: 1.8rem; padding: 0; border-color: #2b3d42; background: #17262a; }
/* Their colour is the sign's own. */
.mark[aria-pressed="false"] { filter: grayscale(1); opacity: 0.35; }
.mark[aria-pressed="false"]:hover { filter: none; opacity: 0.8; }
.form .mark[aria-pressed="true"] { border-color: currentColor; }
li.brick, .mark.brick { color: #ff6b6b; }
li.danger, .mark.danger { color: #f0a65a; }
li.wanted, .mark.wanted { color: #8fd6a8; }
li.brick { background: #aa141e4d; font-weight: 600; }
li.danger { background: #c8782820; }
li.wanted { background: #3c8c5a1c; }
</style>
