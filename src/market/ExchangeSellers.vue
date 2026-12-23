<script setup lang="ts">
// Who sells it on the trade site's exchange. It is asked once for each item, and again when the user says so.
import { invoke } from "@tauri-apps/api/core";
import { shallowRef, watch } from "vue";
import { language, t } from "../i18n/i18n";
import type { CopiedItem } from "../item/item";
import ExchangeOffers from "../trade/ExchangeOffers.vue";
import { isOwnAccount } from "../trade/offers";
import type { TradeOptions } from "../trade/search-options";
import { useTradeRequest } from "../trade/trade-request";
import { exchangeOffers, exchangeQuery, sortOffers, type Offer } from "./exchange";
import { prices } from "./prices";

const props = defineProps<{ /** Of the thing, on the site. */ id: string; item: CopiedItem; league: string; options?: Partial<TradeOptions> }>();
const emit = defineEmits<{ layout: [] }>();

const request = useTradeRequest();
const { error, loading } = request;
const found = shallowRef<{ total: number; offers: Offer[] }>();
async function search() {
  const { id, league, options } = props;
  if (request.lacks(league)) return;
  const query = exchangeQuery(id, options?.saleType);
  await request.send(() => invoke<{ total?: number; result?: Record<string, unknown> }>("trade_exchange", { league, query }), async (answer) => {
    const theirs = exchangeOffers(answer).filter(({ account }) => !isOwnAccount(account, options?.account));
    const { units = {}, league: ofPrices } = prices.snapshot ?? {};
    found.value = { total: answer.total ?? 0, offers: sortOffers(theirs, ofPrices === league ? units : {}).slice(0, options?.listings === 20 ? 20 : 10) };
  });
}
watch(() => [props.id, props.item, props.league, props.options?.saleType], () => {
  request.forget();
  found.value = undefined;
  search();
}, { immediate: true });
watch([found, error, loading], () => emit("layout"), { flush: "post" });
</script>

<template>
  <section class="sellers">
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="loading">{{ t("Searching…") }}</p>
    <template v-else-if="found">
      <p>{{ t("{n} sellers on the exchange", { n: found.total.toLocaleString(language) }) }} <button type="button" class="again" @click="search">{{ t("Search again") }}</button></p>
      <ExchangeOffers v-if="found.offers.length" :offers="found.offers" @layout="emit('layout')" @error="(text) => (error = text)" />
    </template>
    <p v-else-if="error && league"><button type="button" class="again" @click="search">{{ t("Search again") }}</button></p>
  </section>
</template>

<style scoped>
.sellers { margin-top: 0.4rem; padding-top: 0.4rem; border-top: 1px solid #2b3d42; }
p { margin: 0 0 0.25rem; color: #c0cdca; font-size: 0.85em; }
.error { color: #ff8a7e; }
.again { padding: 0; border: 0; background: none; color: #f2b84b; font: inherit; text-decoration: underline dotted; cursor: pointer; }
.again:hover { text-decoration-style: solid; }
</style>
