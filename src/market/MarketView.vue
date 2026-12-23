<script setup lang="ts">
// Something that comes in stacks: what it is worth, how that has changed, and who sells it.
import { openUrl } from "@tauri-apps/plugin-opener";
import { computed, nextTick, onMounted, watch } from "vue";
import { modData } from "../data/mod-data";
import { t } from "../i18n/i18n";
import type { CopiedItem } from "../item/item";
import type { TradeOptions } from "../trade/search-options";
import AppIcon from "../ui/AppIcon.vue";
import { exchangeUrl } from "./exchange";
import ExchangeSellers from "./ExchangeSellers.vue";
import { ninjaUrl, priceLabel, prices, valueLabel } from "./prices";
import { sparkline } from "./rows";

const props = defineProps<{
  item: CopiedItem;
  /** In English, as it is sold. */
  name: string;
  units?: string[];
  /** To search in. "": not known yet. */
  league: string;
  /** Look for them too: one request. */
  sellers: boolean;
  options?: Partial<TradeOptions>;
}>();
const emit = defineEmits<{ layout: []; /** To the full search, on its exchange. */ advanced: [] }>();

const units = computed(() => (props.units?.length ? props.units : ["exalted", "divine"]));
const count = computed(() => props.item.stackSize ?? 0);
const price = computed(() => priceLabel(props.name, units.value));
const trend = computed(() => prices.snapshot?.trends?.[props.name]);
const curve = computed(() => sparkline(trend.value?.days ?? []));
const facts = computed(() => [
  { is: t("Price"), what: price.value },
  { is: t("The stack ({n})", { n: count.value }), what: count.value > 1 && priceLabel(props.name, units.value, count.value) },
  { is: t("Volume an hour"), what: trend.value?.volume && valueLabel(trend.value.volume, units.value) },
].filter(({ what }) => what));

const page = computed(() => ninjaUrl(props.name));
const source = computed(() => t("Price on poe.ninja ({league})", { league: prices.snapshot?.league ?? props.league }));
const site = computed(() => props.league && exchangeUrl(props.name, modData, props.league, props.options?.saleType));

onMounted(() => nextTick(() => emit("layout")));
watch([facts, curve, () => props.sellers], () => emit("layout"), { flush: "post" });
</script>

<template>
  <section class="goods">
    <h2>{{ item.name ?? item.baseType }}</h2>
    <p class="kind">{{ [item.itemClass, count ? t("Stack of {n}", { n: count }) : ""].filter(Boolean).join(" · ") }}</p>
    <template v-if="price">
      <dl>
        <template v-for="{ is, what } in facts" :key="is"><dt>{{ is }}</dt><dd>{{ what }}</dd></template>
        <template v-if="trend">
          <dt>{{ t("Last 7 days") }}</dt>
          <dd class="trend" :class="{ down: trend.change < 0 }">
            <svg v-if="curve" viewBox="0 0 60 20" aria-hidden="true"><path :d="curve" /></svg>
            {{ trend.change > 0 ? "+" : "" }}{{ Math.round(trend.change) }}%
          </dd>
        </template>
      </dl>
      <p class="source"><a v-if="page" :href="page" :title="t('Open this item on poe.ninja')" @click.prevent="openUrl(page)">{{ source }} <AppIcon name="external-link" /></a><template v-else>{{ source }}</template></p>
    </template>
    <p v-else class="source">{{ t(prices.error || "No poe.ninja price for this item yet.") }}</p>

    <ExchangeSellers v-if="sellers && modData.exchange?.[name]" :id="modData.exchange[name]!" :item="item" :league="league" :options="options" @layout="emit('layout')" />
    <div class="actions">
      <button type="button" class="advanced" :title="t('Every option of the bulk exchange')" @click="emit('advanced')">{{ t("Advanced Trading") }}</button>
      <button v-if="site" type="button" class="site" @click="openUrl(site)">{{ t("Exchange on the trade site") }} <AppIcon name="external-link" /></button>
    </div>
  </section>
</template>

<style scoped>
.goods { padding: 0.25rem 0 0.4rem; }
h2 { margin: 0; color: #eaf0ea; font-size: 1.1em; }
.kind { margin: 0.1rem 0 0.5rem; color: #9db0b0; }
dl { display: grid; grid-template-columns: max-content 1fr; align-items: baseline; gap: 0.25rem 1rem; margin: 0; }
dt { color: #9db0b0; }
dd { margin: 0; color: #eaf0ea; font-weight: 600; }
dd:first-of-type { color: #6fd08c; font-size: 1.15em; }
.trend { display: flex; align-items: center; gap: 0.5rem; color: #6fd08c; }
.down { color: #e05a4f; }
svg { width: 60px; height: 20px; }
path { fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linejoin: round; }
.source { margin: 0.45rem 0; color: #84989a; font-size: 0.85em; }
a { color: inherit; text-decoration: underline dotted; }
a:hover { color: #f2b84b; }
.actions { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.5rem; }
button { padding: 0.3rem 0.7rem; border: 1px solid #2b3d42; border-radius: 5px; background: #17262a; color: #eaf0ea; font: inherit; cursor: pointer; }
button:hover { border-color: #6fd08c; }
</style>
