<script setup lang="ts">
// The league, at the top of the options: used by every check (currency prices, price check).
import { onMounted, onUnmounted, ref } from "vue";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getSettings, saveSettings, type Settings } from "./settings";
import { currentLeague, loadLeagues, prices, refreshPrices } from "../market/prices";
import { t } from "../i18n/i18n";

const settings = ref<Settings | null>(null);
const leagueError = ref("");

async function setLeague(league: string) {
  const next = await saveSettings({ prices: { league } });
  settings.value = next;
  refreshPrices(next.prices);
}

let unlisten: UnlistenFn | undefined;
onMounted(async () => {
  settings.value = await getSettings();
  unlisten = await listen<Settings>("settings-changed", ({ payload }) => (settings.value = payload));
  loadLeagues().catch((e) => (leagueError.value = String(e)));
});
onUnmounted(() => unlisten?.());
</script>

<template>
  <div v-if="settings" class="league">
    <div class="row">
      <span class="name">{{ t("League") }}</span>
      <select :value="settings.prices.league" @change="setLeague(($event.target as HTMLSelectElement).value)">
        <option value="">
          {{ currentLeague(prices.leagues) ? t("Current league: {league}", { league: currentLeague(prices.leagues) }) : t("Current league (softcore)") }}
        </option>
        <option v-for="l in prices.leagues" :key="l.name" :value="l.name">{{ l.displayName }}</option>
        <option
          v-if="settings.prices.league && !prices.leagues.some((l) => l.name === settings!.prices.league)"
          :value="settings.prices.league"
        >
          {{ settings.prices.league }}
        </option>
      </select>
    </div>
    <p class="help">
      {{ t("Used by every check: the currency prices and the price check.") }}
      <template v-if="!settings.prices.league">{{ t("Follows the new league by itself when it starts.") }}</template>
      <template v-if="leagueError"> · {{ leagueError }}</template>
    </p>
  </div>
</template>

<style scoped>
.league { border: 1px solid #365057; border-radius: 6px; background: #17262a; padding: 0.5rem 0.7rem; margin-bottom: 0.8rem; }
.row { display: flex; align-items: center; gap: 0.8rem; }
.name { color: #f2b84b; font-size: 1.1rem; }
select { background: #0f1b1e; color: #eaf0ea; border: 1px solid #2b3d42; border-radius: 4px; padding: 0.2rem 0.4rem; }
.help { color: #84989a; font-size: 0.85em; margin: 0.3rem 0 0; }
</style>
