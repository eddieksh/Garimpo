<script setup lang="ts">
// The site's exchange of what comes in stacks: what for what, and from whom.
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { computed, nextTick, useTemplateRef, watch } from "vue";
import { language, t } from "../i18n/i18n";
import { exchangeOffers, sortOffers } from "../market/exchange";
import { prices } from "../market/prices";
import { numberIn, textIn } from "../ui/field";
import { buildExchangeQuery, exchangeName, exchangeSiteUrl } from "./exchange-search";
import ExchangeOffers from "./ExchangeOffers.vue";
import ExchangePicker from "./ExchangePicker.vue";
import { isOwnAccount } from "./offers";
import SearchActions from "./SearchActions.vue";
import type { TradeOptions } from "./search-options";
import type { SearchSession } from "./search-session";
import { STATUSES } from "./site-lists";
import type { TradeRequest } from "./trade-request";

const props = defineProps<{ session: SearchSession; request: TradeRequest; options?: Partial<TradeOptions>; league: string; back: string }>();
const emit = defineEmits<{ clear: []; back: []; layout: [] }>();

const AT_ONCE = 20;
const { error } = props.request;
const exchange = computed(() => props.session.exchange);
const found = computed(() => props.session.offers);
const changed = computed(() => !!found.value && (found.value.league !== props.league || found.value.query !== JSON.stringify(buildExchangeQuery(exchange.value))));

const results = useTemplateRef<HTMLElement>("results");
async function send() {
  const { session, request, league, options } = props;
  if (request.lacks(league)) return emit("layout");
  if (!exchange.value.want.length) {
    error.value = t("Choose at least one item under What I want.");
    return emit("layout");
  }
  const query = buildExchangeQuery(exchange.value);
  await request.send(() => invoke<{ total?: number; result?: Record<string, unknown> }>("trade_exchange", { league, query }), async (answer) => {
    const units = prices.snapshot?.league === league ? prices.snapshot.units : {};
    const offers = exchangeOffers(answer).filter(({ account }) => !!query.query.account || !isOwnAccount(account, options?.account));
    // Each thing apart: a cheap one says nothing of the price of another.
    const things = [...new Set(offers.map(({ item }) => item))];
    session.offers = {
      total: answer.total ?? 0, shown: AT_ONCE, query: JSON.stringify(query), league,
      offers: things.flatMap((thing) => sortOffers(offers.filter(({ item }) => item === thing), units)),
    };
  });
  await nextTick();
  emit("layout");
  await nextTick();
  if (!error.value) results.value?.scrollIntoView?.({ block: "nearest" });
}
function openSite() {
  if (!props.request.lacks(props.league)) openUrl(exchangeSiteUrl(exchange.value, props.league));
}
watch(() => [found.value?.shown, found.value?.offers.length].join(), () => emit("layout"), { flush: "post" });
</script>

<template>
  <div>
    <SearchActions :request="request" :back="back" @search="send" @site="openSite" @clear="emit('clear')" @back="emit('back')" />
    <div class="columns">
      <div>
        <ExchangePicker class="want" :title="t('What I want')" :chosen="exchange.want" @change="(ids) => (exchange.want = ids)" @layout="emit('layout')" />
        <ExchangePicker class="have" :title="t('What I have')" :chosen="exchange.have" @change="(ids) => (exchange.have = ids)" @layout="emit('layout')" />
        <p v-if="!exchange.have.length" class="hint">{{ t("With nothing here, sellers asking for any currency are shown.") }}</p>
      </div>
      <div>
        <h3>{{ t("Exchange options") }}</h3>
        <div class="fields">
          <label class="field wide"><span class="name">{{ t("Listing type") }}</span><select class="status" :value="exchange.status" @change="exchange.status = textIn($event)"><option v-for="{ id, text } in STATUSES" :key="id" :value="id">{{ t(text) }}</option></select></label>
          <label class="field wide"><span class="name">{{ t("Seller Account") }}</span><input type="text" class="account" :value="exchange.account" :placeholder="t('Enter account name...')" @change="exchange.account = textIn($event).trim()" /></label>
          <label class="field wide"><span class="name">{{ t("Minimum stock") }}</span><input type="number" min="0" class="minimum" :value="exchange.minimum" :placeholder="t('min')" @change="exchange.minimum = numberIn($event)" /></label>
          <label class="check"><input type="checkbox" class="fulfillable" :checked="exchange.fulfillable" @change="exchange.fulfillable = !exchange.fulfillable" />{{ t("Only offers the seller has the stock for") }}</label>
          <label class="check"><input type="checkbox" class="collapse" :checked="exchange.collapse" @change="exchange.collapse = !exchange.collapse" />{{ t("Collapse Listings by Account") }}</label>
        </div>
        <section v-if="found" ref="results" class="results">
          <h3>{{ t("Offers") }}</h3>
          <p>{{ t("{n} sellers on the exchange", { n: found.total.toLocaleString(language) }) }}<span v-if="changed" class="stale"> · {{ t("the search changed: press Search again") }}</span></p>
          <ExchangeOffers v-if="found.offers.length" :offers="found.offers.slice(0, found.shown)" :item-name="exchangeName" @layout="emit('layout')" @error="(text) => (error = text)" />
          <p v-else class="hint">{{ t("No seller matches: ask for less stock, or accept other currencies.") }}</p>
          <button v-if="found.shown < found.offers.length" type="button" class="load-more" @click="found.shown += AT_ONCE">{{ t("Show more ({shown} of {total})", { shown: found.shown, total: found.offers.length }) }}</button>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.check { grid-column: 1 / -1; }
.results p { margin: 0.25rem 0; font-size: 0.85em; }
</style>
