<script setup lang="ts">
// What the user wears, saved by hand from a copy in the game: to compare other items with, and add up.
import { computed } from "vue";
import { modData } from "../data/mod-data";
import { t } from "../i18n/i18n";
import { itemVerdict, scoreSkipped } from "../item/gear-score";
import { WEAPON_SLOTS, inactiveSlot, slotTitle } from "../item/gear-slots";
import { readItem } from "../item/item";
import { activeProfile } from "../maps/map-check";
import AppIcon from "../ui/AppIcon.vue";
import type { Changes } from "./changes";
import type { Settings } from "./settings";

const props = defineProps<{ settings: Settings }>();
const emit = defineEmits<{ save: [changes: Changes<Settings>] }>();
const check = computed(() => props.settings.itemCheck);
const saveCheck = (itemCheck: Changes<Settings["itemCheck"]>) => emit("save", { itemCheck });

/** The weapons first, then by their names. */
const order = (slot: string) => WEAPON_SLOTS.indexOf(slot) + 1 || WEAPON_SLOTS.length + 1;
const gear = computed(() => {
  const { showScore, scoreSkip, weaponSets, activeSet, levels } = check.value;
  const rules = activeProfile(props.settings.mapCheck).items;
  return Object.entries(props.settings.myGear)
    .map(([slot, text]) => {
      const item = readItem(text);
      const scored = item && showScore && !scoreSkipped(item, scoreSkip);
      return { slot, item, score: scored ? itemVerdict(item, modData, rules, levels) : undefined, idle: inactiveSlot(slot, weaponSets, activeSet) };
    })
    .sort((a, b) => order(a.slot) - order(b.slot) || a.slot.localeCompare(b.slot));
});
const total = computed(() => {
  const worn = gear.value.filter(({ idle }) => !idle);
  const scores = worn.flatMap(({ score }) => (score ? [score.total] : []));
  return { points: Math.round(10 * scores.reduce((sum, points) => sum + points, 0)) / 10, items: scores.length, left: worn.length - scores.length };
});
const hasWeapons = computed(() => gear.value.some(({ slot }) => WEAPON_SLOTS.includes(slot)));

/** A place is translated ("Ring 1"); a type of item goes by its name in the game. */
function nameOf(slot: string) {
  const { key, params } = slotTitle(slot);
  return params || /^Ring \d$/.test(slot) ? t(key, params) : slot;
}
const forget = (slots: string[]) => emit("save", { myGear: Object.fromEntries(slots.map((slot) => [slot, null])) });
</script>

<template>
  <div class="gear">
    <label class="switch">
      <input type="checkbox" :checked="check.compare" @change="saveCheck({ compare: !check.compare })" />
      <span>
        <strong>{{ t("Compare with my gear") }}</strong>
        <small>{{ t("Buttons on equipment: \"This is my gear\" saves the item shown as the one you wear (one per slot, three rings for the Ritualist), \"Compare\" puts it side by side with the item shown. Saving is done by hand only: reading what your character wears from the game would break GGG's rules. A shortcut can open the comparison (Options → Shortcuts, not set by default).") }}</small>
      </span>
    </label>
    <div v-if="check.compare" class="mine">
      <h3>{{ t("My saved gear:") }}</h3>
      <p v-if="!gear.length" class="quiet">{{ t("None yet: copy your own item in game, then click \"This is my gear\" on it.") }}</p>
      <ul v-else>
        <li v-for="{ slot, item, score, idle } in gear" :key="slot" :class="{ idle }" :title="idle ? t('Weapon set not in use: left out of the total') : ''">
          <span class="quiet">{{ nameOf(slot) }}</span>
          <span :class="item?.rarity.toLowerCase()">{{ item?.name || item?.baseType || t("Unknown item") }}<span v-if="item?.name" class="quiet"> · {{ item.baseType }}</span></span>
          <b :style="{ color: score?.verdict?.color }" :title="score?.verdict ? t(score.verdict.label) : ''">{{ score?.total }}</b>
          <button type="button" :title="t('Forget this item (save another one from the overlay)')" @click="forget([slot])"><AppIcon name="x" /></button>
        </li>
      </ul>
      <div v-if="hasWeapons" class="sets">
        {{ t("Weapon sets:") }}
        <label><input type="radio" name="weapon-sets" :checked="check.weaponSets !== 'both'" @change="saveCheck({ weaponSets: 'swap' })" /> {{ t("Only the set in use counts") }}</label>
        <button
          v-if="check.weaponSets !== 'both'" type="button" :title="t('Swap weapon sets, as in game: the other set counts in the total and is compared with')"
          @click="saveCheck({ activeSet: check.activeSet === 2 ? 1 : 2 })"
        >⇄ {{ t("Set {n} in use: swap", { n: check.activeSet ?? 1 }) }}</button>
        <label><input type="radio" name="weapon-sets" :checked="check.weaponSets === 'both'" @change="saveCheck({ weaponSets: 'both' })" /> {{ t("Both sets count") }}</label>
      </div>
      <p v-if="total.items">
        <b>{{ t("Total gear score: {n}", { n: total.points }) }}</b>
        <span class="quiet">
          {{ total.items === 1 ? t("1 item") : t("{n} items, average {avg}", { n: total.items, avg: Math.round(total.points / total.items) }) }}
          <template v-if="total.left"> · {{ t("{n} not scored (types left out)", { n: total.left }) }}</template>
        </span>
      </p>
      <button v-if="gear.length > 1" type="button" @click="forget(gear.map(({ slot }) => slot))">{{ t("Remove all") }}</button>
    </div>
  </div>
</template>

<style scoped>
.switch { display: flex; align-items: flex-start; gap: 0.5rem; cursor: pointer; }
.switch input { margin-top: 0.25rem; }
strong { display: block; font-weight: 500; color: #eaf0ea; }
small { display: block; margin: 0.2rem 0 0.4rem; }
small, .quiet { font-size: 0.85em; color: #84989a; }
.mine { margin: 0.3rem 0 0.8rem; padding: 0.5rem 0.8rem; background: #0f1b1e; border: 1px solid #203236; border-radius: 6px; color: #c0cdca; }
h3 { margin: 0; font-size: 1rem; font-weight: 500; color: #eaf0ea; }
p { margin: 0.4rem 0; }
ul { margin: 0.3rem 0; padding: 0; list-style: none; }
li { display: grid; grid-template-columns: 8rem minmax(0, 1fr) auto auto; gap: 0.7rem; align-items: center; padding: 0.2rem 0; border-top: 1px solid #1a2a2e; }
li.idle { opacity: 0.45; }
b { font-variant-numeric: tabular-nums; }
.magic { color: #8888ff; }
.rare { color: #e8d77a; }
.unique { color: #c9a26a; }
button { padding: 0.1rem 0.5rem; font: inherit; color: #c0cdca; background: #17262a; border: 1px solid #2b3d42; border-radius: 4px; cursor: pointer; }
button:hover { border-color: #6d8e97; }
.sets { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem 0.9rem; margin: 0.4rem 0; }
</style>
