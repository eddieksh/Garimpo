<script setup lang="ts">
// Beside the currencies of the bar: quality, sockets, augments, gems, the anvil. One is chosen, and it says what it would
// do to this item.
import { computed, ref, watch } from "vue";
import { modData } from "../data/mod-data";
import { t } from "../i18n/i18n";
import type { CopiedItem } from "../item/item";
import { textIn } from "../ui/field";
import { craftContext } from "./craft-item";
import { craftPrices } from "./craft-prices";
import { effectLines, STATES } from "./craft-words";
import KnownFacts from "./KnownFacts.vue";
import { methodStatus } from "./method-status";
import { CRAFT_FAMILIES, craftMethods } from "./methods";
import { RUNEFORGING, type Known } from "./special-crafts";

const props = defineProps<{ item: CopiedItem; units?: string[] }>();
const emit = defineEmits<{ layout: [] }>();

const METHODS = craftMethods(modData).filter(({ name, engine }) => engine.by === "special" || name === RUNEFORGING);
const FAMILIES = CRAFT_FAMILIES.map(({ id, name }) => ({ id, name, methods: METHODS.filter(({ family }) => family === id) })).filter(({ methods }) => methods.length);

const isOpen = ref(false);
const chosen = ref("");
const known = ref<Known>({});
watch(() => props.item, () => { known.value = {}; });
watch([isOpen, chosen, known], () => emit("layout"), { flush: "post" });

const method = computed(() => METHODS.find(({ name }) => name === chosen.value));
const context = computed(() => (isOpen.value ? craftContext(props.item, modData, [], known.value) : undefined));
const status = computed(() => method.value && context.value && methodStatus(method.value, context.value));
const materials = computed(() => status.value?.special?.materials ?? [{ name: chosen.value, count: 1 }]);
const cost = computed(() => {
  const prices = craftPrices(props.units);
  if (!prices.shown || status.value?.state === "no") return "";
  return t("Cost of one use: {price}", { price: prices.together(materials.value) || t("no price") });
});
</script>

<template>
  <details class="other-crafts" @toggle="isOpen = ($event.target as HTMLDetailsElement).open">
    <summary>{{ t("Quality, sockets, augments and gems") }}</summary>
    <template v-if="isOpen">
      <select :value="chosen" :aria-label="t('What to use on the item')" @change="chosen = textIn($event)">
        <option value="" disabled>{{ t("What to use on the item") }}</option>
        <optgroup v-for="{ id, name, methods } in FAMILIES" :key="id" :label="t(name)"><option v-for="{ name: one } in methods" :key="one" :value="one">{{ one }}</option></optgroup>
      </select>
      <template v-if="method && status">
        <p :class="status.state">{{ STATES[status.state].sign }} {{ t(status.reason ?? STATES[status.state].words) }}</p>
        <p v-for="line in effectLines(status.special?.effect ?? '')" :key="line">{{ line }}</p>
        <p v-if="status.special?.note"><small>{{ t(status.special.note) }}</small></p>
        <p v-if="status.special?.materials">{{ t("Recipe: {list}", { list: materials.map(({ name, count }) => `${count} ${name}`).join(" + ") }) }}</p>
        <p v-if="cost">{{ cost }}</p>
        <KnownFacts v-if="status.state !== 'no' || Object.keys(known).length" :method="method" :known="known" @tell="(more) => (known = { ...known, ...more })" />
      </template>
    </template>
  </details>
</template>

<style scoped>
.other-crafts { margin: 0.5rem 0; font-size: 0.88em; color: #c0cdca; }
summary { cursor: pointer; color: #9db0b0; }
summary:hover { color: #eaf0ea; }
select { max-width: 100%; margin-top: 0.4rem; padding: 0.25rem 0.5rem; font: inherit; color: #eaf0ea; background: #17262a; border: 1px solid #46626a; border-radius: 4px; }
p { margin: 0.3rem 0 0; }
small { color: #9db0b0; font-size: 0.93em; }
.yes { color: #6fd08c; }
.maybe { color: #f2b84b; }
.no { color: #ff8a7e; }
:deep(h4) { margin: 0.3rem 0; font-size: 0.95em; }
:deep(fieldset label) { display: block; }
:deep(input[type="number"]) { width: 4rem; }
</style>
