<script setup lang="ts">
// The item check: the user's own gear, the score, where its colours go, and the tiers each build wants.
import { computed } from "vue";
import { t } from "../i18n/i18n";
import GearScoreSettings from "./GearScoreSettings.vue";
import MyGearSettings from "./MyGearSettings.vue";
import TierRuleSettings from "./TierRuleSettings.vue";
import type { FrameSpot } from "./settings";
import { useSettings } from "./use-settings";

const say = (text: string) => text;
const { settings, save } = useSettings();
const check = computed(() => settings.value?.itemCheck);

const FRAMES = [
  { key: "gradeFrame", other: "scoreFrame", label: say("Most frequent tier mark (★ ⚠ ⛔)") },
  { key: "scoreFrame", other: "gradeFrame", label: say("Gear score verdict") },
] as const;
const SPOTS: { id: FrameSpot; label: string }[] = [{ id: "none", label: say("Off") }, { id: "title", label: say("Title bar") }, { id: "border", label: say("Border") }];
/** Two colours can't be in one place. */
const taken = (by: (typeof FRAMES)[number]["other"], spot: FrameSpot) => spot !== "none" && check.value![by] === spot;
</script>

<template>
  <section v-if="settings && check">
    <h2>{{ t("Item check") }}</h2>
    <label class="switch">
      <input type="checkbox" :checked="check.enabled" @change="save({ itemCheck: { enabled: !check.enabled } })" />
      <span>
        <strong>{{ t("Colour each modifier by its tier") }}</strong>
        <small>{{ t("Mark the tiers of a modifier ★ green (wanted), ⚠ orange (fair) or ⛔ red (too low): the overlay colours them, with a summary at the top of the item. Each mark has a tier range (\"from\" and \"to\"; one box for one tier, none for every tier), and any can stay off. Click a modifier in the overlay, or set it here.") }}</small>
      </span>
    </label>
    <MyGearSettings :settings="settings" @save="save" />
    <template v-if="check.enabled">
      <GearScoreSettings :settings="settings" @save="save" />
      <fieldset>
        <legend>{{ t("Overlay colours:") }}</legend>
        <div v-for="{ key, other, label } in FRAMES" :key="key" class="frame">
          <span>{{ t(label) }}</span>
          <label v-for="spot in SPOTS" :key="spot.id" :class="{ taken: taken(other, spot.id) }" :title="taken(other, spot.id) ? t('Already used by the other colour') : ''">
            <input type="radio" :name="key" :disabled="taken(other, spot.id)" :checked="check[key] === spot.id" @change="save({ itemCheck: { [key]: spot.id } })" />
            {{ t(spot.label) }}
          </label>
        </div>
      </fieldset>
      <TierRuleSettings :settings="settings" @save="save" />
    </template>
  </section>
</template>

<style scoped>
h2 { margin: 0 0 0.4rem; font-size: 1.1rem; color: #f2b84b; }
.switch { display: flex; align-items: flex-start; gap: 0.5rem; cursor: pointer; }
.switch input { margin-top: 0.25rem; }
strong { display: block; font-weight: 500; color: #eaf0ea; }
small { display: block; margin: 0.2rem 0 0.4rem; font-size: 0.85em; color: #84989a; }
fieldset { margin: 0.8rem 0; padding: 0.5rem 0.8rem; border: 1px solid #203236; border-radius: 6px; color: #c0cdca; }
legend { padding: 0 0.3rem; color: #eaf0ea; }
.frame { display: grid; grid-template-columns: minmax(12rem, 18rem) repeat(3, auto) 1fr; gap: 0.2rem 1rem; align-items: center; }
.frame label { cursor: pointer; }
.frame .taken { opacity: 0.4; cursor: not-allowed; }
@media (max-width: 760px) { .frame { grid-template-columns: repeat(3, auto) 1fr; } .frame > span { grid-column: 1 / -1; } }
</style>
