<script setup lang="ts">
// The prices of poe.ninja: whether they show, and in which currencies.
import { computed, onMounted, ref } from "vue";
import { language, t } from "../i18n/i18n";
import { PRICE_UNITS, prices, refreshPrices, type PriceUnit } from "../market/prices";
import "./form.css";
import OnOff from "./OnOff.vue";
import { getSettings, type Settings } from "./settings";
import { useSettings } from "./use-settings";

const { settings, error, save } = useSettings();
async function set(change: Partial<Settings["prices"]>) {
  await save({ prices: change });
  void refreshPrices(settings.value!.prices);
}
function toggle(unit: PriceUnit) {
  const { units } = settings.value!.prices;
  set({ units: units.includes(unit) ? units.filter((one) => one !== unit) : [...units, unit] });
}
onMounted(async () => refreshPrices((await getSettings()).prices));

const isAsking = ref(false);
async function askNow() {
  isAsking.value = true;
  await refreshPrices(settings.value!.prices, true).catch(() => {}); // `prices.error` says it.
  isAsking.value = false;
}
const time = computed(() => new Date(prices.snapshot?.fetchedAt ?? 0).toLocaleTimeString(language.value, { hour: "2-digit", minute: "2-digit" }));
</script>

<template>
  <section v-if="settings" class="form">
    <h2>{{ t("Prices") }}</h2>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
    <OnOff :title="t('Show the price of ticked currencies (poe.ninja)')" :on="settings.prices.enabled" @turn="(enabled) => set({ enabled })" />
    <template v-if="settings.prices.enabled">
      <div class="line">
        {{ t("Shown in") }}
        <label v-for="{ id, name } in PRICE_UNITS" :key="id"><input type="checkbox" class="unit" :checked="settings.prices.units.includes(id)" @change="toggle(id)" />{{ t(name) }}</label>
      </div>
      <div class="line">
        <button type="button" class="now" :disabled="isAsking" @click="askNow">{{ t(isAsking ? "Refreshing…" : "Refresh prices now") }}</button>
        <p v-if="prices.error" class="error">{{ t("Couldn't get the prices:") }} {{ t(prices.error) }}</p>
        <p v-else-if="prices.snapshot">{{ t("Prices of {league}, updated at {time}. Refreshed every hour.", { league: prices.snapshot.league, time }) }}</p>
      </div>
    </template>
  </section>
</template>
