<script setup lang="ts">
// The league of every price and search. "": the current one, whichever that is.
import { computed, onMounted, ref } from "vue";
import { t } from "../i18n/i18n";
import { currentLeague, loadLeagues, prices, refreshPrices } from "../market/prices";
import { textIn } from "../ui/field";
import "./form.css";
import { useSettings } from "./use-settings";

const { settings, error, save } = useSettings();
const chosen = computed(() => settings.value?.prices.league ?? "");
const current = computed(() => currentLeague(prices.leagues));
/** One that has ended is still the user's choice. */
const isGone = computed(() => !!chosen.value && prices.leagues.every(({ name }) => name !== chosen.value));
async function choose(league: string) {
  await save({ prices: { league } });
  void refreshPrices(settings.value!.prices);
}
const unknown = ref("");
onMounted(() => loadLeagues().catch((failure) => { unknown.value = String(failure); }));
</script>

<template>
  <div v-if="settings" class="form league">
    <label class="line">
      {{ t("League") }}
      <select :value="chosen" @change="choose(textIn($event))">
        <option value="">{{ current ? t("Current league: {league}", { league: current }) : t("Current league (softcore)") }}</option>
        <option v-for="{ name, displayName } in prices.leagues" :key="name" :value="name">{{ displayName }}</option>
        <option v-if="isGone" :value="chosen">{{ chosen }}</option>
      </select>
    </label>
    <p>{{ t("Used by every check: the currency prices and the price check.") }} {{ chosen ? "" : t("Follows the new league by itself when it starts.") }}</p>
    <p v-if="error || unknown" class="error" role="alert">{{ t(error || unknown) }}</p>
  </div>
</template>

<style scoped>
.league { gap: 0.4rem; margin-bottom: 1rem; padding: 0.7rem 0.9rem; border-left: 3px solid #f2b84b; background: #17262a; }
</style>
