<script setup lang="ts">
// An item in one number: what each number is called, and the types of item that have none.
import { computed } from "vue";
import { modData } from "../data/mod-data";
import { t } from "../i18n/i18n";
import { UNIQUE_TYPE, listingLook, scoreTypes, verdictColor } from "../item/gear-score";
import { remembered } from "../shell/remembered";
import type { Changes } from "./changes";
import { DEFAULT_LEVELS, numberOf } from "./score-levels";
import type { ItemCheck, ScoreLevel, Settings } from "./settings";

const props = defineProps<{ settings: Settings }>();
const emit = defineEmits<{ save: [changes: Changes<Settings>] }>();
const check = computed(() => props.settings.itemCheck);
const save = (itemCheck: Partial<ItemCheck>) => emit("save", { itemCheck });

const say = (text: string) => text;
const LOOKS = [{ id: "highlight", name: say("Listings highlighted") }, { id: "normal", name: say("Listings normal") }, { id: "dim", name: say("Listings dimmed") }] as const;
const levels = computed(() => (check.value.levels.length ? check.value.levels : DEFAULT_LEVELS));
const setLevel = (place: number, change: Partial<ScoreLevel>) => save({ levels: levels.value.map((level, its) => (its === place ? { ...level, ...change } : level)) });
const colorOf = ({ color }: ScoreLevel, rank: number) => verdictColor({ rank, of: levels.value.length, color });
const typed = (event: Event) => (event.target as HTMLInputElement | HTMLSelectElement).value;

const listOpen = remembered("items.skipOpen", false);
const types = [UNIQUE_TYPE, ...scoreTypes(modData)];
const LISTS = [{ key: "scoreSkip", title: say("Counted in the gear score") }, { key: "tradeSkip", title: say("Scored and coloured in the price check") }] as const;
const left = (key: "scoreSkip" | "tradeSkip") => check.value[key] ?? [];
const toggle = (key: "scoreSkip" | "tradeSkip", type: string) =>
  save({ [key]: left(key).includes(type) ? left(key).filter((other) => other !== type) : [...left(key), type] });
const nameOf = (type: string) => (type === UNIQUE_TYPE ? t("Uniques (every type)") : type === "Coins" ? t("Coins (Prospero's Coin)") : type);
</script>

<template>
  <div class="score">
    <label class="switch">
      <input type="checkbox" :checked="check.showScore" @change="save({ showScore: !check.showScore })" />
      <span>
        <strong>{{ t("Gear score") }}</strong>
        <small>{{ t("Every modifier's tiers are worth points: 100 for T1, 90 for T2, 80 for T3… The item's score is the sum of its modifiers' points, shown at the top of the item with a verdict, and on the price check's listings. Change a modifier's points in its \"pts\" box (the best tier's points, each lower tier 10% less; \"per tier\" to type them one by one, 0 to ignore it).") }}</small>
        <small class="warning">{{ t("⚠ An endgame feature: the scores are made for high-level items. While levelling, almost everything you find will show as \"Bad gear\", which doesn't mean it is: a low-level item has low tiers by nature and can be the best you can get. Turn the gear score off while levelling if it gets in your way.") }}</small>
      </span>
    </label>
    <template v-if="check.showScore">
      <p>
        {{ t("Verdicts (score from … to …; an empty box has no limit):") }}
        <button type="button" :title="t('Bad up to 300, Good from 300 to 420, Awesome from 420')" @click="save({ levels: DEFAULT_LEVELS })">{{ t("Default values") }}</button>
      </p>
      <div v-for="(level, rank) in levels" :key="rank" class="level">
        <input type="color" :value="colorOf(level, rank)" :title="t('Colour of this verdict')" @change="setLevel(rank, { color: typed($event) })" />
        <input class="name" :value="t(level.label)" :style="{ color: colorOf(level, rank) }" @change="setLevel(rank, { label: typed($event) })" />
        <input class="end" inputmode="decimal" :value="level.min ?? ''" :placeholder="t('no min')" @change="setLevel(rank, { min: numberOf(typed($event)) })" />
        {{ t("to") }}
        <input class="end" inputmode="decimal" :value="level.max ?? ''" :placeholder="t('no max')" @change="setLevel(rank, { max: numberOf(typed($event)) })" />
        <select
          v-if="check.tradeVerdicts" :value="listingLook({ rank, of: levels.length, listing: level.listing })" :title="t('How the price check shows listings with this verdict')"
          @change="setLevel(rank, { listing: typed($event) as ScoreLevel['listing'] })"
        ><option v-for="{ id, name } in LOOKS" :key="id" :value="id">{{ t(name) }}</option></select>
      </div>
      <label class="switch">
        <input type="checkbox" :checked="check.tradeVerdicts" @change="save({ tradeVerdicts: !check.tradeVerdicts })" />
        {{ t("Colour the price check's listings by these verdicts (each verdict's listings highlighted, normal or dimmed, as chosen above)") }}
      </label>
      <details :open="listOpen" @toggle="listOpen = ($event.target as HTMLDetailsElement).open">
        <summary>
          {{ t("Item types left out") }}
          <small>{{ t("{a} from the gear score, {b} from the price check", { a: left("scoreSkip").length, b: left("tradeSkip").length }) }}</small>
        </summary>
        <p class="quiet">{{ t("A type left out of the gear score gets no score or verdict (flasks and charms would always look bad, for example); left out of the price check, its listings are neither scored nor coloured. Left out of both by default: uniques (hard to scale), charms, flasks, coins, tablets and relics.") }}</p>
        <table>
          <thead><tr><td></td><th>{{ t("Gear score") }}</th><th>{{ t("Price check") }}</th></tr></thead>
          <tbody>
            <tr v-for="type in types" :key="type">
              <td>{{ nameOf(type) }}</td>
              <td v-for="{ key, title } in LISTS" :key="key"><input type="checkbox" :checked="!left(key).includes(type)" :title="t(title)" @change="toggle(key, type)" /></td>
            </tr>
          </tbody>
        </table>
      </details>
    </template>
  </div>
</template>

<style scoped>
.score { padding: 0.6rem 0.8rem; background: #0f1b1e; border: 1px solid #203236; border-radius: 6px; color: #c0cdca; }
.switch { display: flex; align-items: flex-start; gap: 0.5rem; margin: 0.4rem 0; cursor: pointer; }
.switch input { margin-top: 0.25rem; }
strong { display: block; font-weight: 500; color: #eaf0ea; }
small { display: block; margin-top: 0.2rem; }
small, .quiet { font-size: 0.85em; color: #84989a; }
.warning { color: #f0a65a; }
p { margin: 0.5rem 0; }
button, select, input:not([type]) { padding: 0.15rem 0.5rem; font: inherit; color: #eaf0ea; background: #17262a; border: 1px solid #2b3d42; border-radius: 4px; }
button { cursor: pointer; }
.level { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; margin: 0.3rem 0; }
.level [type="color"] { width: 1.9rem; height: 1.7rem; padding: 0; background: none; border: 0; cursor: pointer; }
.level .name { width: 11rem; }
.level .end { width: 4.5rem; text-align: center; }
summary { cursor: pointer; }
summary small { display: inline; margin-left: 0.4rem; }
th { padding: 0 0.8rem; font-size: 0.85em; font-weight: 400; color: #84989a; }
td:not(:first-child) { text-align: center; }
</style>
