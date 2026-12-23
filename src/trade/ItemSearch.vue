<script setup lang="ts">
// The site's search of items: every filter of its form, sent on the user's press and never by itself.
import { openUrl } from "@tauri-apps/plugin-opener";
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";
import { language, t } from "../i18n/i18n";
import type { verdict } from "../item/gear-score";
import type { CopiedItem } from "../item/item";
import type { ItemRules } from "../item/tier-rules";
import { activeFilters, buildQuery, needsLogin, siteUrl } from "./advanced-search";
import ItemFilters from "./ItemFilters.vue";
import ModifierGroups from "./ModifierGroups.vue";
import { isOwnAccount } from "./offers";
import SearchActions from "./SearchActions.vue";
import type { TradeOptions } from "./search-options";
import type { SearchSession } from "./search-session";
import { accountOf, fetchTen, hasMore, searchSite, type Found } from "./site-search";
import type { TradeRequest } from "./trade-request";
import TradeListings from "./TradeListings.vue";

const props = defineProps<{
  session: SearchSession;
  request: TradeRequest;
  /** What it can start from again. */
  item: CopiedItem | null;
  restartable: boolean;
  options?: Partial<TradeOptions>;
  league: string;
  back: string;
  rules?: ItemRules;
  scoreLevels?: Parameters<typeof verdict>[1];
}>();
const emit = defineEmits<{ restart: [empty: boolean]; back: []; layout: [] }>();

const { loading, error } = props.request;
const search = computed(() => props.session.search);
const found = computed(() => props.session.found);
const query = () => buildQuery(search.value);
const changed = computed(() => !!found.value && (found.value.league !== props.league || found.value.query !== JSON.stringify(query())));
const active = computed(() => activeFilters(search.value));

/** The user's own offers aren't what they look for, unless they ask for a seller by name. */
function wanted({ query }: Found) {
  const byName = !!JSON.parse(query).query.filters?.trade_filters?.filters.account;
  return (offer: Record<string, any>) => byName || !isOwnAccount(accountOf(offer), props.options?.account);
}
async function send() {
  const { session, request, league, options } = props;
  if (request.lacks(league)) return emit("layout");
  if (needsLogin(search.value)) {
    // The site would say no.
    error.value = t("The trade site only answers weighted sums when you are logged in: press Trade site to run this search there, or untick the weighted group.");
    return emit("layout");
  }
  await request.send(() => searchSite(league, query()), async (now) => {
    session.found = now;
    await fetchTen(now, wanted(now));
    if (options?.listings === 20 && session.found === now) await fetchTen(now, wanted(now));
  });
  await showResults();
}
async function more(now: Found) {
  await props.request.send(() => fetchTen(now, wanted(now)), async () => {});
  emit("layout");
}
function openSite() {
  if (!props.request.lacks(props.league)) openUrl(siteUrl(search.value, props.league));
}

const results = useTemplateRef<HTMLElement>("results");
/** In a narrow window they are far under what was pressed. */
async function showResults() {
  await nextTick();
  emit("layout");
  await nextTick();
  if (!error.value) results.value?.scrollIntoView?.({ block: "nearest" });
}

const groups = ref<InstanceType<typeof ModifierGroups>>();
watch(() => [active.value.length, search.value.off.length, found.value?.listings.length].join(), () => emit("layout"), { flush: "post" });
</script>

<template>
  <div>
    <SearchActions :request="request" :back="back" @search="send" @site="openSite" @clear="emit('restart', true)" @back="emit('back')">
      <button v-if="restartable" type="button" class="from-item" :title="t('Forget the changes and start again from the item')" @click="emit('restart', false)">{{ t("Restart from the item") }}</button>
    </SearchActions>

    <div class="active">
      {{ active.length ? t("Active filters ({n})", { n: active.length }) : t("No filter yet: every item on sale matches.") }}
      <button v-for="{ key, label, value, off, clear } in active" :key="key" type="button" class="chip" :class="{ off }" :title="off ? t('Switched off, not applied. Click to remove it') : t('Click to remove this filter')" @click="clear(search)">
        {{ t(label) }} <b v-if="value">{{ t(value) }}</b> <span aria-hidden="true">✕</span>
      </button>
    </div>

    <div class="columns">
      <ItemFilters :search="search" :hints="session.hints" :open="session.open" @add-stat="(id) => groups?.mustHave(id)" @layout="emit('layout')" />
      <div>
        <ModifierGroups ref="groups" :search="search" @layout="emit('layout')" />
        <section v-if="found" ref="results" class="results">
          <h3>{{ t("Listings") }}</h3>
          <p>
            {{ t("{n} results", { n: found.total.toLocaleString(language) }) }}
            <template v-if="found.leftOut">· {{ t("{n} of your own left out", { n: found.leftOut }) }}</template>
            <span v-if="changed" class="stale"> · {{ t("the search changed: press Search again") }}</span>
          </p>
          <TradeListings
            v-if="found.listings.length" :listings="found.listings" :league="found.league" :query="query" :rules="item ? rules : undefined" :item-class="item?.itemClass" :score-levels="scoreLevels"
            @layout="emit('layout')" @error="(text) => (error = text)"
          />
          <p v-if="!found.total" class="hint">{{ t("Nothing on sale matches: remove a filter, or lower a value.") }}</p>
          <p v-if="hasMore(found)" class="hint">
            <button type="button" class="load-more" :disabled="loading" @click="more(found)">{{ loading ? t("Loading…") : t("Load 10 more") }}</button>
            {{ t("{shown} of the first {ids} loaded.", { shown: found.fetched, ids: found.ids.length }) }}
          </p>
          <p v-else-if="found.total > found.ids.length" class="hint">{{ t("The trade site gives the first {n} listings of a search: narrow it to see others.", { n: found.ids.length }) }}</p>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.active { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem; margin: 0.45rem 0; padding: 0.35rem 0; border: solid #2b3d42; border-width: 1px 0; color: #eaf0ea; font-size: 0.85em; }
.chip { border-color: #2f7a63; text-align: left; }
.chip b { color: #6fd08c; }
.chip.off { border-style: dashed; opacity: 0.6; }
.results p { margin: 0.25rem 0; font-size: 0.85em; }
</style>
