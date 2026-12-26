<script setup lang="ts">
// Home: the league's market at a glance, the items followed, the deal hunter and the keys to use in game.
import { computed, onMounted, watch } from "vue";
import { followedRows, marketRows, movers, percent, sparkline, tone } from "../market/rows";
import { checkIdeas, payingNow } from "../craft/ideas-now";
import { uniques } from "../market/uniques";
import { hunter, refreshMarket } from "../hunter/service";
import { ENOUGH, demandOf } from "../demand/demand";
import { demand } from "../demand/service";
import { optionText } from "../trade/site-lists";
import { divineInExalted, priceText } from "../market/price-text";
import { formatPrice, prices } from "../market/prices";
import { NAMES_KEY } from "../options/keys";
import type { Settings } from "../options/settings";
import type { Place } from "./places";
import { language, t } from "../i18n/i18n";
import "../ui/tools.css";

const props = defineProps<{ settings: Settings }>();
defineEmits<{ go: [Place] }>();

/** Under this, a move of a few Exalted Orbs looks huge in percent. */
const WORTH = 20;
const rows = computed(() => marketRows(prices.snapshot, uniques.snapshot));
const moves = computed(() => [
  { title: "Rising", list: movers(rows.value, "up", WORTH, 6) },
  { title: "Falling", list: movers(rows.value, "down", WORTH, 6) },
]);
const followed = computed(() => followedRows(rows.value, props.settings.followed));
/** Only what is no longer chance. */
const wanted = computed(() => (props.settings.demandTracker ? demandOf(demand.data).filter(({ gone }) => gone >= ENOUGH).slice(0, 3) : []));
const divine = computed(() => divineInExalted());
const divineRow = computed(() => rows.value.find((r) => r.name === "Divine Orb"));
onMounted(() => void refreshMarket(props.settings).catch(() => {}));
watch(() => prices.snapshot?.fetchedAt, () => void checkIdeas(), { immediate: true });

const on = computed(() => props.settings.hunter.watches.filter((w) => w.enabled).length);
const watching = computed(() => Object.values(hunter.statuses).filter((s) => s.state === "watching").length);
const hunting = computed(() => {
  if (!props.settings.hunter.enabled) return t("Off");
  if (watching.value) return t("{n} searches live", { n: watching.value });
  return on.value ? t("Ready: it starts with the game") : t("Nothing hunted yet");
});
const keys = computed(() => {
  const k = props.settings.shortcuts;
  return [
    { name: "Mod check", key: k.modCheck },
    { name: "Price check", key: k.tradeSearch },
    { name: "Trade site", key: k.tradeSite },
    ...(props.settings.screenRead ? [{ name: "Value of the items on the ground", key: props.settings.groundOnAlt ? NAMES_KEY : k.screenRead }] : []),
    { name: "Travel to the offer", key: k.buyOffer },
  ];
});
</script>

<template>
  <section class="tool home">
    <header>
      <p class="dim">{{ prices.snapshot?.league ?? t("Loading prices…") }}</p>
      <h1 v-if="divine" class="headline">
        {{ "1 Divine =" }} <span class="gold">{{ formatPrice(divine) }}</span> {{ "Exalted" }}
        <span v-if="divineRow?.change !== undefined" class="move" :class="tone(divineRow.change)">{{ t("{change} in 7 days", { change: percent(divineRow.change) }) }}</span>
      </h1>
    </header>
    <p v-if="uniques.error || prices.error" class="bad">{{ t("Market prices not updated: {error}", { error: t(uniques.error || prices.error) }) }}</p>

    <div class="columns">
      <div class="market">
        <div v-for="m in moves" :key="m.title">
          <h2>{{ t(m.title) }}</h2>
          <ul v-if="m.list.length" class="plain">
            <li v-for="r in m.list" :key="r.key">
              <span class="what" :title="r.base ? `${r.name} · ${r.base}` : r.name">{{ r.name }}</span>
              <span class="price">{{ priceText(r.exalted) }}</span>
              <svg class="spark" :class="tone(r.change)" viewBox="0 0 60 20" aria-hidden="true"><path :d="sparkline(r.days)" /></svg>
              <span class="change" :class="tone(r.change)">{{ percent(r.change!) }}</span>
            </li>
          </ul>
          <p v-else class="dim">{{ t("No big move this week.") }}</p>
        </div>
        <button class="small" @click="$emit('go', 'market')">{{ t("See the whole market") }}</button>
      </div>

      <aside>
        <div class="box">
          <h2>{{ t("Deal hunter") }}</h2>
          <p><span class="lamp" :class="{ live: settings.hunter.enabled }"></span> {{ hunting }}</p>
          <p v-if="hunter.deals.length" class="good">{{ t("{n} deals found since it started", { n: hunter.deals.length }) }}</p>
          <button class="small" @click="$emit('go', 'hunter')">{{ t("Open the hunter") }}</button>
        </div>
        <div v-if="payingNow.length" class="box">
          <h2>{{ t("Worth checking now") }}</h2>
          <ul class="plain">
            <li v-for="idea in payingNow.slice(0, 3)" :key="idea.to" :title="`${idea.parts.map(({ name, count }) => `${count} × ${name}`).join(' + ')} → ${idea.to}`">
              <span class="what">{{ idea.to }}</span>
              <span :class="{ good: idea.verdict === 'pays' }">{{ idea.verdict === "pays" ? percent(idea.margin) : t("Check in the game") }}</span>
            </li>
          </ul>
          <button class="small" @click="$emit('go', 'profit')">{{ t("See the recipes") }}</button>
        </div>
        <div v-if="wanted.length" class="box">
          <h2>{{ t("In demand") }}</h2>
          <ul class="plain">
            <li v-for="row in wanted" :key="row.kind"><span class="what">{{ t(optionText("type_filters", "category", row.kind)) }}</span><span class="price">{{ priceText(row.price!) }}</span></li>
          </ul>
          <button class="small" @click="$emit('go', 'demand')">{{ t("See what leaves fast") }}</button>
        </div>
        <div class="box">
          <h2>{{ t("Followed") }}</h2>
          <ul v-if="followed.length" class="plain">
            <li v-for="f in followed" :key="f.item.name + f.item.base">
              <span class="what">{{ f.item.name }} <span v-if="f.item.alert?.told" class="good" :title="t('Reached: {price}', { price: priceText(f.item.alert.exalted) })">{{ t("price reached") }}</span></span>
              <span class="price">{{ f.row ? priceText(f.row.exalted) : "—" }}</span>
              <span class="change" :class="tone(f.since)" :title="t('Since {date}', { date: new Date(f.item.since).toLocaleDateString(language) })">{{ f.since === undefined ? "" : percent(f.since) }}</span>
            </li>
          </ul>
          <p v-else class="dim">{{ t("Click the star of an item in the market to follow its price here.") }}</p>
        </div>
        <div class="box">
          <h2>{{ t("In the game") }}</h2>
          <dl>
            <template v-for="k in keys" :key="k.name"><dt>{{ t(k.name) }}</dt><dd><kbd v-if="k.key.code">{{ k.key.label }}</kbd><button v-else class="small" @click="$emit('go', 'options')">{{ t("no key") }}</button></dd></template>
          </dl>
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.home { max-width: 68rem; }
header { margin-bottom: 1.4rem; }
header p { margin: 0; }
.tool .headline { font-size: clamp(1.5rem, 1rem + 2.2vw, 2.3rem); line-height: 1.15; color: #eaf0ea; margin: 0; }
.gold { color: #f2b84b; }
.move { font-size: 0.95rem; font-weight: 500; letter-spacing: 0; white-space: nowrap; margin-left: 0.4rem; }
.columns { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(14rem, 1fr); gap: 1.6rem; align-items: start; }
.market { display: grid; gap: 1.2rem; }
.market > button { justify-self: start; }
.tool h2 { margin: 0 0 0.35rem; font-size: 1.05rem; color: #eaf0ea; }
li { display: flex; align-items: center; gap: 0.7rem; padding: 0.32rem 0; border-bottom: 1px solid #203236; font-variant-numeric: tabular-nums; }
li:last-child { border-bottom: none; }
.what { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.price { color: #c0cdca; white-space: nowrap; }
.change { min-width: 4.2rem; text-align: right; }
.tool .box { border-radius: 10px; border-color: #20363b; padding: 0.8rem 0.95rem; margin-bottom: 0.8rem; }
.lamp { display: inline-block; width: 0.55rem; height: 0.55rem; margin-right: 0.25rem; border-radius: 50%; background: #46626a; }
.lamp.live { background: #6fd08c; }
dl { display: grid; grid-template-columns: 1fr auto; gap: 0.4rem 0.8rem; margin: 0; align-items: center; }
dd { margin: 0; text-align: right; }
kbd { padding: 0.1rem 0.5rem; border: 1px solid #46626a; border-radius: 6px; background: #0f1b1e; color: #ffcf70; font: inherit; font-size: 0.88em; white-space: nowrap; }
@media (max-width: 860px) { .columns { grid-template-columns: 1fr; } }
</style>
