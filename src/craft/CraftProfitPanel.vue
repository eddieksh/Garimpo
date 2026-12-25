<script setup lang="ts">
// Craft profit: for each craft the user follows, what it costs with today's prices, what its result
// sells for, and how both move. The result's price is read on the trade site only when asked.
import { computed, onMounted, ref, watch } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { currencyValue } from "../hunter/hunter";
import { refreshMarket } from "../hunter/service";
import { divineInExalted, priceText } from "../market/price-text";
import { inExalted, profitOf, readingOf, readProjects, withReading, type Amount, type CraftProject, type Market, type Material } from "./profit";
import CraftIdeas from "./CraftIdeas.vue";
import type { Idea } from "./ideas";
import { percent, sparkline } from "../market/rows";
import { buildQuery } from "../trade/advanced-search";
import { openTrade } from "../saved/saved-trade";
import { readEntry, type SavedEntry } from "../saved/entry";
import { errorText } from "../trade/listing";
import { toListing } from "../trade/offers";
import { modData } from "../data/mod-data";
import { PRICE_UNITS, prices, resolveLeague } from "../market/prices";
import { saveSettings, type Settings } from "../options/settings";
import { language, t } from "../i18n/i18n";
import "../ui/tools.css";

const UNITS = PRICE_UNITS;
const props = defineProps<{ settings: Settings }>();
const STORAGE_KEY = "garimpo.craftProfit";
const projects = ref<CraftProject[]>(readProjects(localStorage.getItem(STORAGE_KEY)));
watch(projects, (all) => localStorage.setItem(STORAGE_KEY, JSON.stringify(all)), { deep: true });
const crafts = ref<SavedEntry[]>([]);
const trades = ref<SavedEntry[]>([]);
const material = ref<Record<string, string>>({});
const errors = ref<Record<string, string>>({});
const reading = ref("");
/** The craft asked to be deleted. */
const asking = ref("");

const market = computed<Market>(() => {
  const s = prices.snapshot;
  const exalted = s?.units.exalted;
  return { value: (n) => (exalted && s?.values[n] ? s.values[n]! / exalted : undefined), trend: (n) => s?.trends?.[n], divine: divineInExalted(), chaos: exalted && s?.units.chaos ? s.units.chaos / exalted : undefined };
});
const names = computed(() => Object.keys(prices.snapshot?.values ?? {}).sort());
const results = computed(() => projects.value.map((p) => ({ p, r: profitOf(p, market.value) })));

onMounted(async () => {
  refreshMarket(props.settings);
  const load = async (kind: "craft" | "trade") => (await invoke<{ entries: unknown[] }>("saved_list", { kind }).catch(() => ({ entries: [] }))).entries.map(readEntry).filter((e): e is SavedEntry => !!e);
  [crafts.value, trades.value] = await Promise.all([load("craft"), load("trade")]);
});

const blank = (name: string): CraftProject => ({ id: crypto.randomUUID(), name, base: { amount: 0, unit: "exalted" }, materials: [], attempts: 1, history: [] });
const add = () => projects.value.unshift(blank(t("New craft")));
function addSaved(event: Event) {
  const select = event.target as HTMLSelectElement;
  const entry = crafts.value.find((e) => e.id === select.value);
  select.value = "";
  if (entry) projects.value.unshift({ ...blank(entry.name), materials: (entry.about.materials ?? []).map((m) => ({ ...m })) });
}
const isFollowed = (idea: Idea) => projects.value.some((p) => p.result === idea.to && idea.parts.every(({ name }) => p.materials.some((m) => m.name === name)));
const followIdea = (idea: Idea) => {
  if (!isFollowed(idea)) projects.value.unshift({ ...blank(idea.to), materials: idea.parts.map((part) => ({ ...part })), result: idea.to });
};
function setResult(p: CraftProject, event: Event) {
  const typed = (event.target as HTMLInputElement).value.trim();
  const known = names.value.find((n) => n.toLowerCase() === typed.toLowerCase());
  errors.value[p.id] = typed && !known ? t("Choose an item of the list.") : "";
  if (known || !typed) p.result = known;
}
function addMaterial(p: CraftProject) {
  const name = (material.value[p.id] ?? "").trim();
  const known = names.value.find((n) => n.toLowerCase() === name.toLowerCase());
  if (!known) return void (errors.value[p.id] = t("Choose an item of the list."));
  errors.value[p.id] = "";
  material.value[p.id] = "";
  const have = p.materials.find((m) => m.name === known);
  if (have) have.count++;
  else p.materials.push({ name: known, count: 1 });
}
const numberOf = (event: Event, least: number) => Math.max((event.target as HTMLInputElement).valueAsNumber || 0, least);
function setSale(p: CraftProject, event: Event) {
  const amount = numberOf(event, 0);
  p.sale = amount ? { amount, unit: p.sale?.unit ?? "divine" } : undefined;
}
const setUnit = (a: Amount, event: Event) => (a.unit = (event.target as HTMLSelectElement).value as Amount["unit"]);
/** 0 or nothing: back to the market's. */
function setPrice(m: Material, event: Event) {
  const amount = numberOf(event, 0);
  m.price = amount ? { amount, unit: m.price?.unit ?? "exalted" } : undefined;
}
const each = (m: Material) => (m.price ? inExalted(m.price, market.value) : market.value.value(m.name));

async function chooseSearch(p: CraftProject, event: Event) {
  const id = (event.target as HTMLSelectElement).value;
  errors.value[p.id] = "";
  // Another search is another item: the readings of the first don't compare.
  p.history = [];
  if (!id) return void (p.search = undefined);
  try {
    const entry = readEntry(await invoke("saved_get", { id }));
    const opened = entry && openTrade(entry.data, entry.version, "securable");
    if (!entry || !opened || opened.form.tab !== "items") throw new Error(t("This saved trade is not an item search."));
    p.search = { label: entry.name, query: buildQuery(opened.form.search) };
  } catch (e) {
    errors.value[p.id] = e instanceof Error ? e.message : String(e);
  }
}

/** One search and one fetch, when the user asks. */
async function read(p: CraftProject) {
  if (!p.search || reading.value) return;
  reading.value = p.id;
  errors.value[p.id] = "";
  try {
    const league = await resolveLeague(props.settings.prices?.league ?? "");
    const answer = await invoke<{ id: string; result?: string[]; total?: number }>("trade_search", { league, query: { ...p.search.query, sort: { price: "asc" } } });
    const ids = (answer.result ?? []).slice(0, 10);
    const listings = ids.length ? await invoke<Record<string, unknown>[]>("trade_fetch", { searchId: answer.id, ids }) : [];
    const offers = listings.filter(Boolean).map((x) => toListing(x)).map((l) => {
      const each = l.amount === undefined ? undefined : currencyValue(l.currency, prices.snapshot, modData.exchange ?? {});
      return each && l.amount! * each;
    });
    const found = readingOf(offers.map((o) => o || undefined), answer.total ?? ids.length, Date.now());
    if (!found) throw new Error(t("No priced offer found."));
    const at = projects.value.findIndex((x) => x.id === p.id);
    if (at >= 0) projects.value[at] = withReading(projects.value[at]!, found);
  } catch (e) {
    errors.value[p.id] = e instanceof Error ? e.message : errorText(e);
  } finally {
    reading.value = "";
  }
}
/** In the floating bar, which has to be on. */
const overGame = (craft: boolean) => saveSettings({ dock: craft ? { enabled: true, craft } : { craft } });
const remove = (id: string) => (projects.value = projects.value.filter((p) => p.id !== id));
const last = (p: CraftProject) => p.history[p.history.length - 1]!;
const signed = (v: number) => (v < 0 ? `-${priceText(-v)}` : v ? `+${priceText(v)}` : "0");
</script>

<template>
  <section class="tool profit">
    <h1>{{ t("Craft profit") }}</h1>
    <CraftIdeas :is-followed="isFollowed" :read-key="settings.screenRead ? settings.shortcuts.screenRead.label : ''" :over-game="settings.dock.enabled && settings.dock.craft" :alerts="settings.craftAlert" @over-game="overGame" @alerts="(craftAlert) => saveSettings({ craftAlert })" @follow="followIdea" />
    <h2>{{ t("My crafts") }}</h2>
    <p class="dim">{{ t("Cost = base + materials × tries. The tries are your own estimate: a craft's result is never certain.") }}</p>
    <div class="row actions">
      <button class="primary" @click="add">{{ t("New craft") }}</button>
      <select v-if="crafts.length" :aria-label="t('From a saved craft…')" @change="addSaved">
        <option value="">{{ t("From a saved craft…") }}</option>
        <option v-for="e in crafts" :key="e.id" :value="e.id">{{ e.name }}</option>
      </select>
    </div>
    <p v-if="prices.error" class="bad">{{ t("Market prices not updated: {error}", { error: t(prices.error) }) }}</p>
    <datalist id="craft-materials"><option v-for="n in names" :key="n" :value="n" /></datalist>
    <p v-if="!projects.length" class="dim">{{ t("No craft followed yet.") }}</p>

    <article v-for="{ p, r } in results" :key="p.id" class="box">
      <div class="row">
        <input v-model="p.name" class="name" maxlength="60" :aria-label="t('Name')" />
        <span class="spacer"></span>
        <template v-if="asking === p.id">
          <span class="warn">{{ t("Delete this craft and its price history?") }}</span>
          <button class="small" @click="remove(p.id)">{{ t("Delete") }}</button>
          <button class="small" @click="asking = ''">{{ t("Cancel") }}</button>
        </template>
        <button v-else class="small" @click="asking = p.id">{{ t("Delete") }}</button>
      </div>
      <div class="totals">
        <div><span class="dim">{{ t("Cost") }}</span><strong>{{ r.cost === undefined ? "—" : priceText(r.cost) || "0" }}</strong><span v-if="r.costChange !== undefined" class="dim">{{ t("materials {change} in 7 days", { change: percent(r.costChange) }) }}</span></div>
        <div><span class="dim">{{ t("Sells for") }}</span><strong>{{ r.sale === undefined ? "—" : priceText(r.sale) || "0" }}</strong><span v-if="r.saleChange !== undefined" class="dim">{{ t("{change} in 7 days", { change: percent(r.saleChange) }) }}</span></div>
        <div><span class="dim">{{ t("Profit") }}</span><strong :class="r.profit === undefined ? '' : r.profit >= 0 ? 'good' : 'bad'">{{ r.profit === undefined ? "—" : signed(r.profit) }}</strong><span v-if="r.margin !== undefined" class="dim">{{ percent(r.margin) }}</span></div>
      </div>
      <p v-if="r.missing.length" class="warn">{{ t("Without a price: {names}", { names: r.missing.join(", ") }) }}</p>
      <div class="row">
        <label>{{ t("Base item") }} <input type="number" min="0" step="any" :value="p.base.amount" @change="p.base.amount = numberOf($event, 0)" />
          <select :value="p.base.unit" :aria-label="t('Currency')" @change="setUnit(p.base, $event)"><option v-for="u in UNITS" :key="u.id" :value="u.id">{{ u.short }}</option></select></label>
        <label>{{ t("Tries") }} <input type="number" min="1" step="any" :value="p.attempts" @change="p.attempts = numberOf($event, 1)" /></label>
      </div>
      <ul class="plain">
        <li v-for="(m, i) in p.materials" :key="m.name" class="row line">
          <input type="number" min="1" :value="m.count" :aria-label="t('Count of {name}', { name: m.name })" @change="m.count = Math.round(numberOf($event, 1))" /> × {{ m.name }}
          <span class="dim">{{ each(m) ? priceText(each(m)! * m.count) : t("No price") }}<template v-if="!m.price && market.trend(m.name)"> · {{ percent(market.trend(m.name)!.change) }}</template></span>
          <label class="dim">{{ t("price of one in the game") }} <input class="own" type="number" min="0" step="any" :value="m.price?.amount" :placeholder="t('market')" @change="setPrice(m, $event)" />
            <select v-if="m.price" :value="m.price.unit" :aria-label="t('Currency')" @change="setUnit(m.price, $event)"><option v-for="u in UNITS" :key="u.id" :value="u.id">{{ u.short }}</option></select></label>
          <button class="small" :aria-label="t('Remove {name}', { name: m.name })" @click="p.materials.splice(i, 1)">{{ t("Remove") }}</button>
        </li>
      </ul>
      <form class="row" @submit.prevent="addMaterial(p)">
        <input v-model="material[p.id]" list="craft-materials" class="name" :placeholder="t('Material used in one try…')" :aria-label="t('Material used in one try…')" />
        <button class="small">{{ t("Add") }}</button>
      </form>
      <div class="row">
        <label>{{ t("Sale price") }} <input type="number" min="0" step="any" :value="p.sale?.amount" :placeholder="p.result ? t('market') : p.history.length ? t('read') : ''" @change="setSale(p, $event)" />
          <select v-if="p.sale" :value="p.sale.unit" :aria-label="t('Currency')" @change="setUnit(p.sale, $event)"><option v-for="u in UNITS" :key="u.id" :value="u.id">{{ u.short }}</option></select></label>
        <label>{{ t("or of a market item") }} <input class="result" list="craft-materials" :value="p.result ?? ''" @change="setResult(p, $event)" /></label>
        <label v-if="!p.result">{{ t("or read it from") }}
          <select :value="trades.find((e) => e.name === p.search?.label)?.id ?? ''" @change="chooseSearch(p, $event)">
            <option value="">{{ p.search && !trades.some((e) => e.name === p.search?.label) ? p.search.label : t("a saved trade…") }}</option>
            <option v-for="e in trades" :key="e.id" :value="e.id">{{ e.name }}</option>
          </select></label>
        <button v-if="p.search && !p.result" class="small" :disabled="!!reading" @click="read(p)">{{ reading === p.id ? t("Reading…") : t("Read the price now") }}</button>
      </div>
      <p v-if="!trades.length && !p.result" class="dim">{{ t("To read the sale price from the trade site, save a search in Advanced Trading first.") }}</p>
      <p v-if="p.history.length && !p.result" class="dim">
        {{ t("Lowest {low}, typical {typical} (middle of the 5 cheapest), {n} found, {time}", { low: priceText(last(p).low), typical: priceText(last(p).typical), n: last(p).found, time: new Date(last(p).at).toLocaleString(language) }) }}
        <svg v-if="p.history.length > 1" class="spark" viewBox="0 0 60 20" aria-hidden="true"><path :d="sparkline(p.history.map((h) => h.typical))" /></svg>
      </p>
      <p v-if="errors[p.id]" class="bad" role="alert">{{ t(errors[p.id]!) }}</p>
    </article>
  </section>
</template>

<style scoped>
.spacer { flex: 1; }
.name { width: 20rem; }
.result { width: 14rem; }
.totals { display: flex; flex-wrap: wrap; gap: .5rem 2.5rem; margin-bottom: .6rem; }
.totals > div { display: flex; flex-direction: column; }
.totals strong { font-size: 1.35rem; line-height: 1.3; }
.line { margin-bottom: .3rem; }
</style>
