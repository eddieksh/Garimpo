<script setup lang="ts">
// What the offers found say: from how much, how much usually, and what to ask for the user's own.
import { invoke } from "@tauri-apps/api/core";
import { computed, ref } from "vue";
import { t } from "../i18n/i18n";
import { priceText } from "../market/price-text";
import { prices } from "../market/prices";
import { errorText } from "./listing";
import type { PriceAnswer } from "./price-answer";
import { notedPrice, ownPriceSays } from "./price-check";

const props = defineProps<{
  priceAnswer: PriceAnswer;
  /** The price it is on sale for already. */
  note?: string;
}>();
const emit = defineEmits<{ askLess: []; usualCurrencies: [] }>();
const { answer, loading, error, few, bait, range, notes } = props.priceAnswer;

const own = computed(() => notedPrice(props.note, prices.snapshot?.units ?? {}));
const copied = ref("");
async function copy(note: string) {
  try {
    await invoke("copy_price_note", { note });
    copied.value = note;
  } catch (failure) {
    error.value = errorText(failure);
  }
}
</script>

<template>
  <div class="summary">
    <dl v-if="range">
      <div><dt>{{ t("From") }}</dt><dd>{{ priceText(range.low) }}</dd></div>
      <div class="typical" :title="t('The middle of the {n} cheapest offers', { n: range.of })"><dt>{{ t("Typical price") }}</dt><dd>≈ {{ priceText(range.typical) }}</dd></div>
    </dl>
    <p v-if="range && own" class="own-price">{{ t("Your price: {price}", { price: priceText(own) }) }} · <b>{{ t(ownPriceSays(own, range)) }}</b></p>
    <p v-if="notes.length" class="sell">
      <button v-for="{ label, note } in notes" :key="note" type="button" :title="t('Copies the note, to paste as the price of the item in your stash')" @click="copy(note)">
        {{ t(label) }} <code>{{ copied === note ? t("Copied") : note }}</code>
      </button>
    </p>
    <p v-if="few" class="fixed few-found">
      {{ answer?.total ? t("Few items like this one on sale: this price is a guess.") : t("No item like this one on sale.") }}
      <button type="button" :disabled="loading" @click="emit('askLess')">{{ t("Accept lower values") }}</button>
    </p>
    <p v-if="bait" class="fixed">
      {{ t("Most of these prices are in odd currencies: they may be bait, not the real price.") }}
      <button type="button" @click="emit('usualCurrencies')">{{ t("Exalted or Divine only") }}</button>
    </p>
  </div>
</template>

<style scoped>
.summary { display: grid; gap: 0.35rem; }
.summary:empty { display: none; }
p, dl, dd { margin: 0; }
p { color: #9db0b0; font-size: 0.86em; line-height: 1.5; }
dl { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; border-radius: 4px; background: #0f1b1e; }
dl div { padding: 0.3rem 0.6rem; }
dl div + div { border-left: 1px solid #22353a; }
dt { color: #9db0b0; font-size: 0.82em; }
dd { color: #eaf0ea; font-size: 1.15em; font-weight: 700; }
.typical dd { color: #ffcf70; }
.own-price b { color: #eaf0ea; }
button { padding: 0.2rem 0.6rem; border: 1px solid #2b3d42; border-radius: 4px; background: #17262a; color: #c0cdca; font: inherit; cursor: pointer; }
button:hover:not(:disabled) { border-color: #f2b84b; }
.sell { display: flex; gap: 0.35rem; }
.sell button { display: flex; flex: 1; justify-content: space-between; gap: 0.5rem; }
code { color: #eaf0ea; }
.fixed { color: #f2b84b; }
</style>
