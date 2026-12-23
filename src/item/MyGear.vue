<script setup lang="ts">
// The item next to the one the user wears in its place, which they copied and saved themselves.
import { computed, ref, watch } from "vue";
import { modData } from "../data/mod-data";
import { t } from "../i18n/i18n";
import { gearSlotsFor, inactiveSlot, slotTitle } from "./gear-slots";
import { itemScore } from "./gear-score";
import { readItem, type CopiedItem } from "./item";
import { compareEffects, compareTotals, groupEffects } from "./item-differences";
import type { ItemRules } from "./tier-rules";

const props = defineProps<{
  item: CopiedItem;
  /** As the game copied it: what is saved. */
  text: string;
  /** By slot, the text of what is worn there. */
  gear?: Record<string, string>;
  weaponSets?: "swap" | "both";
  activeSet?: 1 | 2;
  /** Opens the comparison at once. */
  now?: boolean;
  /** Of the item; undefined: scores aren't shown. */
  score?: number;
  rules?: ItemRules;
}>();
const emit = defineEmits<{ save: [slot: string, text: string]; layout: [] }>();

const say = (text: string) => text;
const BY_HAND = say("Your gear is saved by hand: copy your own item in game, then click \"This is my gear\". Garimpo never reads what your character wears: doing it automatically would break GGG's rules.");

const slots = computed(() => gearSlotsFor(props.item.itemClass));
const worn = (slot: string) => (props.gear?.[slot] ? readItem(props.gear[slot]!) : null);
const nameOf = ({ name, baseType }: CopiedItem) => name || baseType;
/** Line ends and spaces change on their way through the clipboard. */
const words = (text = "") => text.split(/\s+/).filter(Boolean).join(" ");
/** Where this very item is worn: there is nothing to compare it with. */
const home = computed(() => slots.value.find((slot) => words(props.gear?.[slot]) === words(props.text)));
const others = computed(() => slots.value.filter((slot) => slot !== home.value && props.gear?.[slot] && !inactiveSlot(slot, props.weaponSets, props.activeSet)));

const against = ref<string>();
const choosing = ref(false);
/** Asked to compare, with nothing to compare it with. */
const nothing = ref(false);
watch(
  [() => props.item, () => props.now],
  () => {
    choosing.value = false;
    against.value = props.now ? others.value[0] : undefined;
    nothing.value = !!props.now && slots.value.length > 0 && !against.value;
  },
  { immediate: true },
);
function compare(slot: string) {
  against.value = against.value === slot ? undefined : slot;
  emit("layout");
}
function save(slot: string) {
  choosing.value = false;
  emit("save", slot, props.text);
}

const mine = computed(() => (against.value ? worn(against.value) : null));
const totals = computed(() => (mine.value ? compareTotals(props.item, mine.value, modData) : []));
const effects = computed(() => groupEffects(mine.value ? compareEffects(props.item, mine.value, modData) : []));
const points = computed(() => {
  if (!mine.value || props.score === undefined) return undefined;
  const { total } = itemScore(mine.value, modData, props.rules);
  return { here: props.score, mine: total, diff: Math.round((props.score - total) * 10) / 10 };
});
const table = computed(() => [...(points.value ? [{ id: "score", label: say("Gear score"), part: false, ...points.value }] : []), ...totals.value]);

const SIGNS = { added: "+ ", removed: "− ", changed: "" };
const gap = (diff: number) => (diff ? `${diff > 0 ? "+" : ""}${diff}` : "=");
const better = (diff: number) => ({ up: diff > 0, down: diff < 0 });
function label(slot: string): string {
  const { key, params } = slotTitle(slot);
  // A class of items keeps the game's own name.
  return params || key.startsWith("Ring ") ? t(key, params) : key;
}
</script>

<template>
  <section v-if="slots.length">
    <div class="actions">
      <span v-if="home" class="home">✓ {{ t("Saved as my gear ({slot})", { slot: label(home) }) }}</span>
      <button v-for="slot in others" :key="slot" type="button" :aria-pressed="against === slot" :title="t('Compare this item with the one you saved as yours.')" @click="compare(slot)">
        ⇄ {{ t("Compare with my gear ({slot})", { slot: label(slot) }) }}
      </button>
      <template v-if="!home">
        <button v-if="slots.length === 1" type="button" :title="`${t('Save this item as the one you wear in this slot, to compare others with it.')}\n${t(BY_HAND)}`" @click="save(slots[0]!)">
          {{ t(gear?.[slots[0]!] ? "Replace my gear ({slot})" : "This is my gear ({slot})", { slot: label(slots[0]!) }) }}
        </button>
        <button v-else type="button" :aria-expanded="choosing" :title="`${t('Save this item as the one you wear in a slot, to compare others with it.')}\n${t(BY_HAND)}`" @click="choosing = !choosing">
          {{ t("This is my gear…") }}
        </button>
      </template>
    </div>
    <div v-if="choosing && !home" class="actions">
      <span>{{ t("Where do you wear it?") }}</span>
      <button v-for="slot in slots" :key="slot" type="button" @click="save(slot)">
        {{ label(slot) }}<small v-if="worn(slot)"> · {{ t("replaces {name}", { name: nameOf(worn(slot)!) }) }}</small>
      </button>
    </div>
    <p v-if="nothing" class="nothing">{{ t("No gear saved for this slot yet: copy your own item in game, then click \"This is my gear\".") }}</p>
    <p v-else-if="!slots.some((slot) => gear?.[slot])" class="note">{{ t(BY_HAND) }}</p>

    <div v-if="mine" class="comparison">
      <table v-if="table.length">
        <thead><tr><td></td><th scope="col">{{ t("This item") }}</th><th scope="col">{{ t("Mine: {name}", { name: nameOf(mine) }) }}</th><td></td></tr></thead>
        <tbody>
          <tr v-for="row in table" :key="row.id" :class="{ part: row.part, score: row.id === 'score' }">
            <th scope="row">{{ t(row.label) }}</th><td>{{ row.here }}</td><td>{{ row.mine }}</td><td :class="better(row.diff)">{{ gap(row.diff) }}</td>
          </tr>
        </tbody>
      </table>
      <p v-else class="note">{{ t("Mine: {name}", { name: nameOf(mine) }) }}</p>
      <div v-for="{ title, kind, rows } in effects" :key="kind" :class="['effects', kind]">
        <h4>{{ t(title) }}</h4>
        <p v-for="(row, place) in rows" :key="place">{{ SIGNS[kind] }}{{ row.line }}<b v-if="kind === 'changed'"> — {{ row.diff }} {{ t("(was {value})", { value: row.mine }) }}</b></p>
      </div>
      <p v-if="effects.length" class="note">{{ t("Changes show This item − Mine, not whether an effect is better. No character DPS or recovery is inferred.") }}</p>
      <p v-else-if="!table.length">{{ t("Nothing to compare on these two items.") }}</p>
      <p class="note">{{ t(BY_HAND) }}</p>
    </div>
  </section>
</template>

<style scoped>
section { margin: 0.3rem 0; }
.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3em; margin-bottom: 0.25em; font-size: 0.8em; }
button { padding: 0.15em 0.55em; border: 1px solid #365057; border-radius: 4px; background: #17262a; color: #c0cdca; font: inherit; cursor: pointer; }
button:hover { border-color: #6d8e97; }
button:is([aria-pressed="true"], [aria-expanded="true"]) { border-color: #2f6a8a; color: #8fc8e8; }
.home, .up, .added { color: #8fd6a8; }
.down, .removed { color: #ff8a8a; }
p { margin: 0.2em 0; }
.nothing { color: #f0a65a; font-size: 0.85em; }
small, .note { color: #84989a; }
.note { font-size: 0.75em; }

.comparison { padding: 0.4em 0.55em; border: 1px solid #2b3d42; border-radius: 4px; background: rgb(255 255 255 / 0.02); font-size: 0.9em; }
table { width: 100%; border-collapse: collapse; }
th { font-weight: normal; }
thead th { max-width: 12em; color: #9db0b0; font-size: 0.85em; }
td, thead th { padding: 0.05em 0 0.05em 0.8em; text-align: right; font-variant-numeric: tabular-nums; }
tbody th { text-align: left; color: #c0cdca; }
.part th { padding-left: 1em; }
.part { font-size: 0.92em; opacity: 0.85; }
.score { font-weight: 600; }
.effects { margin-top: 0.5em; padding-top: 0.3em; border-top: 1px solid #2b3d42; }
.effects h4 { margin: 0; font-size: 1em; }
.effects p { white-space: pre-line; overflow-wrap: break-word; }
.changed b { color: #f2b84b; font-weight: normal; }
</style>
