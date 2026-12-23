<script setup lang="ts">
// The currencies beside the item: those picked show what they would do to it.
import { t } from "../i18n/i18n";
import type { Bench } from "./bench";
import { AVAILABLE_CURRENCIES, BASIC_CURRENCIES, type CurrencyDef } from "./currencies";

const { bench } = defineProps<{ bench: Bench }>();
const { chosen, refusals, iconOf, pick } = bench;

/** The orbs of every day on one side, all the rest on the other. */
const COLUMNS = [true, false].map((basic) => AVAILABLE_CURRENCIES.filter(({ id }) => BASIC_CURRENCIES.includes(id) === basic));
function about({ id, name, effect }: CurrencyDef): string {
  const why = refusals.value[id];
  return `${t(name)}\n${t(effect)}${why ? `\n\n${t(why)}` : ""}`;
}
</script>

<template>
  <aside class="currency-bar">
    <div v-for="(column, place) in COLUMNS" :key="place">
      <button
        v-for="currency in column" :key="currency.id" type="button" :title="about(currency)" :aria-pressed="chosen.includes(currency.id)"
        :class="{ useless: refusals[currency.id] }" @click="pick(currency.id)"
      ><img :src="iconOf(currency.id)" :alt="t(currency.name)" /></button>
    </div>
  </aside>
</template>

<style scoped>
.currency-bar { flex: none; display: flex; align-items: flex-start; gap: 0.25em; margin-top: 2.2em; }
.currency-bar > div { display: grid; gap: 0.25em; }
button { width: 2.6em; height: 2.6em; padding: 0.15em; border: 1px solid #365057; border-radius: 4px; background: #17262a; cursor: pointer; }
button:hover { border-color: #6d8e97; }
button[aria-pressed="true"] { border-color: #6fd08c; background: #15352a; }
img { display: block; width: 100%; height: 100%; object-fit: contain; }
.useless img { filter: grayscale(1); opacity: 0.4; }
</style>
