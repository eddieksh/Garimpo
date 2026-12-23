<script setup lang="ts">
// One filter of the site's form: a choice, a range or a text.
import { computed } from "vue";
import { t } from "../i18n/i18n";
import { textIn } from "../ui/field";
import type { FilterValue } from "./advanced-search";
import RangeFields from "./RangeFields.vue";
import type { TradeFilterDef } from "./site-lists";

const props = defineProps<{
  filter: TradeFilterDef;
  asked?: FilterValue;
  /** The item's. */
  own?: number;
}>();
const emit = defineEmits<{ change: [value: FilterValue] }>();

const name = computed(() => t(props.filter.text ?? props.filter.id));
/** "Yes" and "No" take little room. */
const wide = computed(() => !!props.filter.input || !!props.filter.option?.options.every(({ text }) => text !== "Yes"));
</script>

<template>
  <div class="filter field" :class="{ set: asked, wide }">
    <span class="name" :title="filter.tip && t(filter.tip)">
      {{ name }}
      <button v-if="own !== undefined" type="button" class="own" :title="t('The item\'s value: click to search at least this')" @click="emit('change', { min: own })">{{ own }}</button>
    </span>
    <select v-if="filter.option" :value="asked?.option ?? ''" :aria-label="name" @change="emit('change', { option: textIn($event) })">
      <option v-for="{ id, text } in filter.option.options" :key="id ?? ''" :value="id ?? ''">{{ t(text) }}</option>
    </select>
    <RangeFields v-if="filter.minMax" :min="asked?.min" :max="asked?.max" :of="name" @change="(range) => emit('change', range)" />
    <input v-if="filter.input" type="text" class="text" :value="asked?.input" :placeholder="t(filter.input.placeholder ?? '')" :aria-label="name" @change="emit('change', { input: textIn($event).trim() })" />
  </div>
</template>

<style scoped>
.set .name { color: #6fd08c; }
.own { padding: 0 0.35em; color: #9a9aff; font-size: 0.95em; }
</style>
