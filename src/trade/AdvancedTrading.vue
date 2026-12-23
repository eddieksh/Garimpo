<script setup lang="ts">
// Advanced Trading: the trade site's own search form and its exchange, filled in from the item, to be saved and
// opened again. Nothing is searched until the user asks.
import { computed, nextTick, ref, watch } from "vue";
import { t } from "../i18n/i18n";
import type { verdict } from "../item/gear-score";
import type { CopiedItem } from "../item/item";
import type { ItemRules } from "../item/tier-rules";
import { loadLeagues, prices } from "../market/prices";
import type { Problem, SavedEntry } from "../saved/entry";
import { aboutTrade, openTrade, packTrade, tradeLabel, type TradeForm } from "../saved/saved-trade";
import SavedList from "../saved/SavedList.vue";
import { textIn } from "../ui/field";
import type { ItemStart } from "./advanced-search";
import BulkExchange from "./BulkExchange.vue";
import ItemSearch from "./ItemSearch.vue";
import { DEFAULT_TRADE_OPTIONS, knownSaleType, type TradeOptions } from "./search-options";
import { exchangedAs, restartExchange, restartSearch, sectionsInUse, sessionOf, workIn } from "./search-session";
import { useTradeRequest } from "./trade-request";
import "./trade-form.css";

const props = defineProps<{
  /** None: an empty form. */
  item: CopiedItem | null;
  /** As the price check had it. */
  start?: ItemStart | null;
  options?: Partial<TradeOptions>;
  /** "" while it isn't known. */
  league: string;
  /** What is behind this, for the button back. */
  back: string;
  rules?: ItemRules;
  scoreLevels?: Parameters<typeof verdict>[1];
}>();
const emit = defineEmits<{ layout: []; back: [] }>();
const say = (text: string) => text;
const LEAGUE_GONE = say("The league saved with this trade, {league}, is no longer listed: choose another one before you search.");

const request = useTradeRequest();
const session = ref(sessionOf(props));
/** Another form: what was typed to find something in the last one goes. */
const turn = ref(0);
watch([() => props.item, () => props.start], () => renew(() => { session.value = sessionOf(props); }));
function renew(change: () => void) {
  request.forget();
  change();
  turn.value++;
  layout();
}
const layout = () => nextTick(() => emit("layout"));
watch(() => session.value.tab, layout);

if (!prices.leagues.length) loadLeagues().catch(() => {});
const league = computed(() => session.value.league || props.league);
const isListed = (name: string) => prices.leagues.some((one) => one.name === name);

// ---- Saved ones

const form = (): TradeForm => { const { tab, search, exchange, league } = session.value; return { tab, search, exchange, league }; };
const suggested = computed(() => tradeLabel(form()) || (session.value.tab === "exchange" ? t("Bulk exchange") : t("Item search")));
async function openSaved({ name, data, version }: SavedEntry): Promise<Problem[] | null> {
  const read = openTrade(data, version, knownSaleType(props.options?.saleType ?? DEFAULT_TRADE_OPTIONS.saleType));
  if (!read) return null;
  const { form, problems } = read;
  renew(() => Object.assign(session.value, form, { open: sectionsInUse(form.search), found: undefined, offers: undefined, saved: name }));
  const isGone = form.league !== "" && prices.leagues.length > 0 && !isListed(form.league);
  return isGone ? [...problems, { text: LEAGUE_GONE, vars: { league: form.league } }] : problems;
}

const about = computed(() => {
  const { saved } = session.value;
  if (saved) return t("Saved trade: {name} (league: {league}). Press Search to run it.", { name: saved, league: league.value || t("not known yet") });
  return props.item ? t("Started from {item}", { item: props.item.name ?? props.item.baseType }) : t("No item copied: an empty search");
});
const TABS = [{ id: "items", label: say("Item search") }, { id: "exchange", label: say("Bulk exchange") }] as const;
</script>

<template>
  <section class="trade-form">
    <header class="item-head">
      <h2>{{ t("Advanced Trading") }}</h2>
      <p class="meta">{{ about }}</p>
    </header>
    <p class="hint">{{ t("Every filter of the official trade site. Nothing is searched until you press Search; nothing is bought or sent for you.") }}</p>
    <SavedList kind="trade" :suggested="suggested" :about="aboutTrade(form())" :pack="() => packTrade(form())" :work="() => workIn(session)" :open="openSaved" @layout="layout" />

    <nav>
      <button v-for="{ id, label } in TABS" :key="id" type="button" :class="[`tab-${id}`, { on: session.tab === id }]" :aria-pressed="session.tab === id" @click="session.tab = id">{{ t(label) }}</button>
      <label>
        {{ t("League") }}
        <select :value="session.league" @change="session.league = textIn($event)">
          <option value="">{{ props.league ? t("{league} (from the options)", { league: props.league }) : t("From the options") }}</option>
          <option v-if="session.league && !isListed(session.league)" :value="session.league">{{ session.league }}</option>
          <option v-for="{ name, displayName } in prices.leagues" :key="name" :value="name">{{ displayName }}</option>
        </select>
      </label>
    </nav>

    <ItemSearch
      v-if="session.tab === 'items'" :key="turn" :session="session" :request="request" :item="item" :restartable="!!item && !exchangedAs(props)" :options="options" :league="league" :back="back"
      :rules="rules" :score-levels="scoreLevels" @restart="(empty) => renew(() => restartSearch(session, props, empty))" @back="emit('back')" @layout="layout"
    />
    <BulkExchange
      v-else :key="-1 - turn" :session="session" :request="request" :options="options" :league="league" :back="back"
      @clear="renew(() => restartExchange(session, props))" @back="emit('back')" @layout="layout"
    />
  </section>
</template>

<style scoped>
.trade-form { container-type: inline-size; }
h2 { margin: 0; color: #ffcf70; font-size: 1.15em; }
header p { margin: 0.15rem 0; color: #9db0b0; font-size: 0.8em; }
nav { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem; margin: 0.45rem 0; }
nav button.on { border-color: #6fd08c; color: #6fd08c; }
nav label { display: flex; align-items: center; gap: 0.35rem; min-width: 0; margin-left: auto; font-size: 0.85em; }
nav select { max-width: 17em; font-size: 1em; }
</style>
