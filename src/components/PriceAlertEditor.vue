<script setup lang="ts">
// The price alert of one followed item: the price to tell at, in Exalted or Divine Orbs.
import { computed, ref } from "vue";
import { alertAt, type PriceAlert } from "../market/alerts";
import { divineInExalted } from "../hunter/service";
import { t } from "../i18n";

const props = defineProps<{ price: number; alert?: PriceAlert }>();
const emit = defineEmits<{ save: [PriceAlert | undefined]; close: [] }>();
const divine = divineInExalted();
const from = props.alert?.exalted ?? props.price;
const unit = ref<"exalted" | "divine">(divine && from >= divine * 2 ? "divine" : "exalted");
const amount = ref(String(Number((from / (unit.value === "divine" ? divine! : 1)).toFixed(2))));
const exalted = computed(() => {
  const n = Number(amount.value) * (unit.value === "divine" ? divine! : 1);
  return Number.isFinite(n) && n > 0 ? n : undefined;
});
const says = computed(() => {
  if (!exalted.value || exalted.value === props.price) return "Type a price below or above the one of now.";
  return exalted.value > props.price ? "Tells when it goes up to this price." : "Tells when it goes down to this price.";
});
const ready = computed(() => !!exalted.value && exalted.value !== props.price);
</script>

<template>
  <form class="alert-editor" @submit.prevent="ready && emit('save', alertAt(exalted!, price))">
    <label>{{ t("Alert at") }} <input v-model="amount" type="number" min="0" step="any" /></label>
    <select v-model="unit" :aria-label="t('Currency')">
      <option value="exalted">{{ "Exalted" }}</option>
      <option v-if="divine" value="divine">{{ "Divine" }}</option>
    </select>
    <button type="submit" class="small" :disabled="!ready">{{ t("Save") }}</button>
    <button v-if="alert" type="button" class="small" @click="emit('save', undefined)">{{ t("Remove the alert") }}</button>
    <button type="button" class="small" @click="emit('close')">{{ t("Cancel") }}</button>
    <span class="dim">{{ t(says) }}</span>
  </form>
</template>

<style scoped>
.alert-editor { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem .5rem; padding: .4rem 0 .2rem 1.75rem; }
</style>
