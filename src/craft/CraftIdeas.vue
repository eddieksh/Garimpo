<script setup lang="ts">
// What pays now, among the recipes whose result is certain.
import { computed, ref } from "vue";
import { t } from "../i18n/i18n";
import { priceText } from "../market/price-text";
import { percent, tone } from "../market/rows";
import type { Idea } from "./ideas";
import { ideasNow, payingNow } from "./ideas-now";

defineProps<{ isFollowed: (idea: Idea) => boolean }>();
defineEmits<{ follow: [idea: Idea] }>();

const all = ref(false);
const shown = computed(() => (all.value ? ideasNow.value : payingNow.value));
const signed = (value: number) => `${value < 0 ? "-" : "+"}${priceText(Math.abs(value)) || "0"}`;
</script>

<template>
  <section v-if="ideasNow.length" class="ideas">
    <h2>{{ t("Paying now") }}</h2>
    <p class="dim">{{ t("Recipes whose result is certain, at the average prices of poe.ninja. The gold of the exchange isn't counted: make one before you buy many.") }}</p>
    <p v-if="!payingNow.length">{{ t("None pays at the moment.") }}</p>
    <div v-if="shown.length" class="scroll">
      <table>
        <thead><tr><th>{{ t("Recipe") }}</th><th>{{ t("Cost") }}</th><th>{{ t("Sells for") }}</th><th>{{ t("Profit") }}</th><th>{{ t("7 days") }}</th><th class="extra">{{ t("Activity") }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="idea in shown" :key="idea.from">
            <td>{{ idea.count }} × {{ idea.from }} → <strong>{{ idea.to }}</strong></td>
            <td>{{ priceText(idea.cost) }}</td>
            <td>{{ priceText(idea.sale) }}</td>
            <td :class="idea.profit > 0 ? 'good' : 'bad'">{{ signed(idea.profit) }} <span class="margin">{{ percent(idea.margin) }}</span></td>
            <td :class="tone(idea.change)">{{ idea.change === undefined ? "—" : percent(idea.change) }}</td>
            <td class="dim extra">{{ t("{price} an hour", { price: priceText(idea.volume) }) }}</td>
            <td><span v-if="isFollowed(idea)" class="good">{{ t("In my crafts") }}</span><button v-else class="small follow" @click="$emit('follow', idea)">{{ t("Follow") }}</button></td>
          </tr>
        </tbody>
      </table>
    </div>
    <button v-if="payingNow.length < ideasNow.length" class="small more" :aria-pressed="all" @click="all = !all">{{ all ? t("Only those that pay") : t("See the other {n}", { n: ideasNow.length - payingNow.length }) }}</button>
  </section>
</template>

<style scoped>
.margin { font-size: .85em; opacity: .85; }
.margin { display: inline-block; }
@media (max-width: 760px) { .extra { display: none; } }
.more { margin-top: .6rem; }
</style>
