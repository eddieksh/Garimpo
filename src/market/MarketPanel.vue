<script setup lang="ts">
// Market: prices of the uniques, currencies and materials of the league, their 7-day trend and how
// many are on sale (uniques) or traded an hour (the others). From poe.ninja.
import { computed, onMounted, reactive, ref, watch } from "vue";
import { openUrl } from "@tauri-apps/plugin-opener";
import AppIcon from "../ui/AppIcon.vue";
import { filterRows, followedRows, isSame, marketRows, percent, sparkline, toggleFollowed, tone, type MarketFilter, type MarketRow } from "./rows";
import { withAlert, type PriceAlert } from "./alerts";
import PriceAlertEditor from "./PriceAlertEditor.vue";
import { uniques } from "./uniques";
import { refreshMarket } from "../hunter/service";
import { priceText } from "./price-text";
import { prices } from "./prices";
import { saveSettings, type Settings } from "../options/settings";
import { language, t, writeNumber } from "../i18n/i18n";
import "../ui/tools.css";

const props = defineProps<{ settings: Settings }>();
const emit = defineEmits<{ saved: [Settings] }>();
const STEP = 100;
const filter = reactive<MarketFilter>({ text: "", kind: "all", trend: "all", min: 1, solid: true, sort: "price" });
const shown = ref(STEP);
watch(filter, () => (shown.value = STEP));
const rows = computed(() => marketRows(prices.snapshot, uniques.snapshot));
const found = computed(() => filterRows(rows.value, filter, props.settings.followed));
const at = computed(() => Math.min(prices.snapshot?.fetchedAt ?? Infinity, uniques.snapshot?.fetchedAt ?? Infinity));
const busy = ref(false);
async function refresh(force: boolean) {
  busy.value = true;
  await refreshMarket(props.settings, force).finally(() => (busy.value = false));
}
onMounted(() => refresh(false));

const follows = (r: MarketRow) => props.settings.followed.some((x) => isSame(x, r));
const since = computed(() => new Map(followedRows(rows.value, props.settings.followed).map((f) => [f.row?.key, f.since])));
async function follow(r: MarketRow) {
  emit("saved", await saveSettings({ followed: toggleFollowed(props.settings.followed, r, Date.now()) }));
}
const alertOf = (r: MarketRow) => props.settings.followed.find((x) => isSame(x, r))?.alert;
/** The item whose alert is being set. */
const editing = ref("");
async function setAlert(r: MarketRow, alert: PriceAlert | undefined) {
  // An alert follows the item too.
  const list = follows(r) ? props.settings.followed : toggleFollowed(props.settings.followed, r, Date.now());
  editing.value = "";
  emit("saved", await saveSettings({ followed: withAlert(list, r, alert) }));
}
const hunted = (r: MarketRow) => props.settings.hunter.watches.some((w) => w.kind === "unique" && w.name === r.name && w.base === r.base);
async function hunt(r: MarketRow) {
  emit("saved", await saveSettings({ hunter: { watches: [...props.settings.hunter.watches, { id: crypto.randomUUID(), kind: "unique", name: r.name, base: r.base, enabled: props.settings.hunter.watches.filter((w) => w.enabled).length < 10 }] } }));
}
const page = (r: MarketRow) => (prices.snapshot?.leagueUrl && r.page ? `https://poe.ninja/poe2/economy/${prices.snapshot.leagueUrl}/${r.page}` : undefined);
</script>

<template>
  <section class="tool market">
    <h1>{{ t("Market") }} <span class="dim">{{ prices.snapshot?.league }}</span></h1>
    <div class="row">
      <input v-model="filter.text" type="search" :placeholder="t('Search an item…')" :aria-label="t('Search an item…')" />
      <select v-model="filter.kind" :aria-label="t('Kind')">
        <option value="all">{{ t("Everything") }}</option>
        <option value="followed">{{ t("Followed") }}</option>
        <option value="unique">{{ t("Uniques") }}</option>
        <option value="currency">{{ t("Currencies and materials") }}</option>
      </select>
      <select v-model="filter.trend" :aria-label="t('Trend')">
        <option value="all">{{ t("Any trend") }}</option>
        <option value="up">{{ t("Rising") }}</option>
        <option value="down">{{ t("Falling") }}</option>
      </select>
      <select v-model="filter.sort" :aria-label="t('Sort by')">
        <option value="price">{{ t("Price") }}</option>
        <option value="change">{{ t("Biggest change") }}</option>
        <option value="activity">{{ t("Most traded") }}</option>
        <option value="name">{{ t("Name") }}</option>
      </select>
      <label>{{ t("From") }} <input v-model.number="filter.min" type="number" min="0" /> ex</label>
      <label :title="t('Under 5 on sale, one odd price makes the market.')"><input v-model="filter.solid" type="checkbox" /> {{ t("Hide uncertain prices") }}</label>
      <button class="small" :disabled="busy" @click="refresh(true)">{{ busy ? t("Loading prices…") : t("Refresh") }}</button>
    </div>
    <p v-if="uniques.error || prices.error" class="bad">{{ t("Market prices not updated: {error}", { error: t(uniques.error || prices.error) }) }}</p>
    <p class="dim">{{ t("{n} items", { n: found.length }) }}<template v-if="Number.isFinite(at)"> · {{ t("Prices: poe.ninja, {time}", { time: new Date(at).toLocaleString(language) }) }}</template></p>
    <div class="scroll">
      <table>
        <thead><tr><th>{{ t("Item") }}</th><th>{{ t("Price") }}</th><th>{{ t("7 days") }}</th><th></th><th>{{ t("Activity") }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="r in found.slice(0, shown)" :key="r.key">
            <td>
              <button class="star" :class="{ on: follows(r) }" :aria-pressed="follows(r)" :aria-label="t(follows(r) ? 'Stop following' : 'Follow the price')" :title="t(follows(r) ? 'Stop following' : 'Follow the price')" @click="follow(r)"><AppIcon name="star" /></button>
              <button class="star" :class="{ on: alertOf(r) }" :aria-label="t('Price alert')" :title="t('Price alert')" @click="editing = editing === r.key ? '' : r.key"><AppIcon name="bell" /></button>
              <strong>{{ r.name }}</strong> <span v-if="r.base" class="dim">{{ r.base }}</span>
              <span v-if="since.get(r.key) !== undefined" class="since" :class="tone(since.get(r.key))">{{ t("{change} since you follow it", { change: percent(since.get(r.key)!) }) }}</span>
              <span v-if="alertOf(r) && editing !== r.key" class="since" :class="alertOf(r)!.told ? 'good' : 'dim'">{{ t(alertOf(r)!.told ? "Reached: {price}" : "Alert at {price}", { price: priceText(alertOf(r)!.exalted) }) }}</span>
              <PriceAlertEditor v-if="editing === r.key" :price="r.exalted" :alert="alertOf(r)" @save="setAlert(r, $event)" @close="editing = ''" />
            </td>
            <td>{{ priceText(r.exalted) }}<span v-if="r.shaky" class="warn" :title="t('Under 5 on sale, one odd price makes the market.')"> ?</span></td>
            <td :class="tone(r.change)">{{ r.change === undefined ? "—" : percent(r.change) }}</td>
            <td :class="tone(r.change)"><svg v-if="sparkline(r.days)" class="spark" viewBox="0 0 60 20" aria-hidden="true"><path :d="sparkline(r.days)" /></svg></td>
            <td class="dim"><template v-if="r.listings !== undefined">{{ t("{n} on sale", { n: writeNumber(r.listings) }) }}</template><template v-else-if="r.volume">{{ t("{price} an hour", { price: priceText(r.volume) }) }}</template></td>
            <td>
              <button v-if="r.base && !hunted(r)" class="small" :title="t('Add to the deal hunter')" @click="hunt(r)">{{ t("Hunt") }}</button>
              <span v-else-if="r.base" class="good">{{ t("Hunted") }}</span>
              <button v-if="page(r)" class="small" @click="openUrl(page(r)!)">{{ 'poe.ninja' }}</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="filter.kind === 'followed' && !settings.followed.length" class="dim">{{ t("Nothing followed yet: click the star of an item.") }}</p>
    <button v-if="found.length > shown" class="small more" @click="shown += STEP">{{ t("Show more") }}</button>
  </section>
</template>

<style scoped>
td:last-child > * + * { margin-left: .4rem; }
.more { margin-top: .6rem; }
/* The change says it already. */
@media (max-width: 760px) { :is(th, td):nth-child(4) { display: none; } }
@media (max-width: 640px) { :is(th, td):nth-child(5) { display: none; } }
.tool .star { padding: .1rem; margin-right: .3rem; background: none; border-color: transparent; color: #6d8e97; vertical-align: -.2rem; }
.tool .star svg { width: 1.05rem; height: 1.05rem; display: block; }
.tool .star.on { color: #f2b84b; }
.tool .star.on svg { fill: currentColor; }
.since { display: block; font-size: .85em; padding-left: 3.4rem; }
</style>
