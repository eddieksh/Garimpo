<script setup lang="ts">
// Deal hunter: which items to hunt, how far under the market, and the deals found. The searches
// themselves run in hunter/service.ts, whether this view is open or not.
import { computed, onMounted, onUnmounted, ref } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { limitOf, WATCHES_MAX, type HunterSettings, type HunterWatch } from "./hunter";
import { hunterState } from "./state";
import { priceText } from "../market/price-text";
import { hunter, refreshMarket, travel, type WatchStatus } from "./service";
import { uniques } from "../market/uniques";
import { buildQuery } from "../trade/advanced-search";
import { openTrade } from "../saved/saved-trade";
import { readEntry, type SavedEntry } from "../saved/entry";
import { currencyName } from "../trade/listing";
import { formatPrice, prices } from "../market/prices";
import { saveSettings, type Settings } from "../options/settings";
import { language, t } from "../i18n/i18n";
import "../ui/tools.css";

const props = defineProps<{ settings: Settings }>();
const emit = defineEmits<{ saved: [Settings]; loginOptions: [] }>();
const say = (text: string) => text;

const h = computed(() => props.settings.hunter);
const login = ref(true);
const text = ref("");
const error = ref("");
const trades = ref<SavedEntry[]>([]);
const on = computed(() => h.value.watches.filter((w) => w.enabled).length);

const STATES: Record<WatchStatus["state"], string> = {
  connecting: say("Connecting…"), watching: say("Watching"), paused: say("Paused: the game is closed"),
  waiting: say("The trade site asks to wait"), retrying: say("Connection lost, trying again"), stopped: say("Stopped"),
};

const state = computed(() => {
  const ticked = h.value.watches.filter((w) => w.enabled);
  return hunterState({
    enabled: h.value.enabled, login: login.value, ticked: ticked.length, priced: ticked.filter((w) => limit(w)).length,
    prices: !!prices.snapshot && !!uniques.snapshot, statuses: ticked.flatMap((w) => hunter.statuses[w.id] ?? []),
  });
});
/** Why, in the user's language, and the site's own words as they are. */
function reason({ state, message, detail }: WatchStatus) {
  if (state !== "waiting") return t(message) + (detail ? ` (${detail})` : "");
  const seconds = Number(message);
  return seconds < 120 ? `${seconds} s` : `${Math.ceil(seconds / 60)} min`;
}
/** The official site's login, in a window of its own (trade_login_window.rs). */
const logIn = () => invoke("trade_login_open").catch((e) => (error.value = String(e)));

const found = computed(() => {
  const words = text.value.toLowerCase().split(/\s+/).filter(Boolean);
  return (uniques.snapshot?.items ?? [])
    .filter((u) => words.every((w) => `${u.name} ${u.base}`.toLowerCase().includes(w)) && !h.value.watches.some((x) => x.kind === "unique" && x.name === u.name && x.base === u.base))
    .sort((a, b) => b.exalted - a.exalted)
    .slice(0, 8);
});

async function save(changes: Partial<HunterSettings>) {
  error.value = "";
  try {
    emit("saved", await saveSettings({ hunter: changes }));
  } catch (e) {
    error.value = String(e);
  }
}
const change = (id: string, changes: Partial<HunterWatch>) => save({ watches: h.value.watches.map((w) => (w.id === id ? { ...w, ...changes } : w)) });
const add = (w: Omit<HunterWatch, "id" | "enabled">) => save({ watches: [...h.value.watches, { ...w, id: crypto.randomUUID(), enabled: on.value < WATCHES_MAX }] });
/** An empty box is "not set"; anything else must be a positive number. */
function numberOf(event: Event): number | undefined {
  const value = (event.target as HTMLInputElement).valueAsNumber;
  return Number.isFinite(value) && value > 0 ? value : undefined;
}
const setNumber = (event: Event, key: "discount" | "showSeconds", min: number, max: number) => {
  const value = numberOf(event);
  if (value !== undefined) save({ [key]: Math.min(Math.max(Math.round(value), min), max) });
};

async function addSaved(event: Event) {
  const select = event.target as HTMLSelectElement;
  const id = select.value;
  select.value = "";
  if (!id) return;
  try {
    const entry = readEntry(await invoke("saved_get", { id }));
    const opened = entry && openTrade(entry.data, entry.version, "securable");
    if (!entry || !opened || opened.form.tab !== "items") throw new Error(t("This saved trade is not an item search."));
    await add({ kind: "search", name: entry.name, base: "", query: buildQuery(opened.form.search) });
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}

const limit = (w: HunterWatch) => limitOf(w, h.value.discount, uniques.snapshot);
const time = (at: number) => new Date(at).toLocaleTimeString(language.value, { hour: "2-digit", minute: "2-digit" });

async function test() {
  await invoke("hunter_alert", {
    offer: { id: `test-${Date.now()}`, token: "", title: "Headhunter", detail: `Heavy Belt · ${t("test, not a real offer")}`, price: `5 ${currencyName("exalted")}`, market: "348 div", off: "-99%" },
  }).catch((e) => (error.value = String(e)));
}

let unlisten: UnlistenFn | undefined;
const readLogin = async () => (login.value = await invoke<boolean>("trade_login_status", { hunter: true }).catch(() => false));
onMounted(async () => {
  refreshMarket(props.settings);
  readLogin();
  invoke<{ entries: unknown[] }>("saved_list", { kind: "trade" }).then((l) => (trades.value = l.entries.map(readEntry).filter((e): e is SavedEntry => !!e)), () => {});
  unlisten = await listen("trade-login-changed", readLogin);
});
onUnmounted(() => unlisten?.());
</script>

<template>
  <section class="tool hunter">
    <h1>{{ t("Deal hunter") }}</h1>
    <p class="dim">{{ t("Watches the trade site for the items you choose. When one is listed far under its price, an alert shows over the game: {buy} travels to the seller's hideout, {dismiss} puts it away. You buy the item yourself.", { buy: settings.shortcuts.buyOffer.label, dismiss: settings.shortcuts.dismissOffer.label }) }}</p>
    <div class="box state" :class="{ watching: state.watching }" role="status">
      <strong>{{ state.watching ? t("Watching {n} items", { n: state.watching }) : t(state.text) }}</strong>
      <template v-if="state.action === 'login'">
        <button class="small main" @click="logIn">{{ t("Log in with Path of Exile") }}</button>
        <button class="small" @click="emit('loginOptions')">{{ t("Paste the POESESSID") }}</button>
      </template>
      <button v-else-if="state.action === 'enable'" class="small main" @click="save({ enabled: true })">{{ t("Turn on") }}</button>
    </div>
    <div class="row">
      <label><input type="checkbox" :checked="h.enabled" @change="save({ enabled: ($event.target as HTMLInputElement).checked })" /> <strong>{{ t("Hunt while the game is open") }}</strong></label>
      <label>{{ t("At least") }} <input type="number" min="1" max="99" :value="h.discount" @change="setNumber($event, 'discount', 1, 99)" /> {{ t("% under the market") }}</label>
      <label><input type="checkbox" :checked="h.sound" @change="save({ sound: ($event.target as HTMLInputElement).checked })" /> {{ t("Sound") }}</label>
      <label>{{ t("Shown for") }} <input type="number" min="5" max="120" :value="h.showSeconds" @change="setNumber($event, 'showSeconds', 5, 120)" /> {{ t("seconds") }}</label>
      <button class="small" :disabled="!h.enabled" :title="t('Shows a made-up offer: go back to the game to see it.')" @click="test">{{ t("Test the alert") }}</button>
    </div>
    <p class="warn dim">{{ t("The trade site has no official access for apps: this uses your own login, at your own risk.") }}</p>
    <p v-if="error || hunter.error" class="bad" role="alert">{{ t(error || hunter.error) }}</p>
    <p v-if="uniques.error || prices.error" class="bad">{{ t("Market prices not updated: {error}", { error: t(uniques.error || prices.error) }) }}</p>

    <h2>{{ t("Hunted items") }} <span class="dim">{{ t("{n} of {max} on", { n: on, max: WATCHES_MAX }) }}</span></h2>
    <div v-if="h.watches.length" class="scroll">
      <table>
        <thead><tr><th>{{ t("Item") }}</th><th>{{ t("Market") }}</th><th>{{ t("% under") }}</th><th :title="t('In Exalted Orbs. Replaces the discount.')">{{ t("Or top price (ex)") }}</th><th>{{ t("Alert up to") }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="w in h.watches" :key="w.id">
            <td>
              <label><input type="checkbox" :checked="w.enabled" :disabled="!w.enabled && on >= WATCHES_MAX" @change="change(w.id, { enabled: ($event.target as HTMLInputElement).checked })" /> <strong>{{ w.name }}</strong></label>
              <span class="dim">{{ w.kind === "search" ? t("saved trade") : w.base }}</span>
              <div v-if="h.enabled && w.enabled" class="dim" :class="{ good: hunter.statuses[w.id]?.state === 'watching', bad: hunter.statuses[w.id]?.state === 'stopped' }">
                <template v-if="!limit(w)">{{ w.kind === "search" ? t("Type a top price to start.") : t("No market price yet: type a top price.") }}</template>
                <template v-else-if="hunter.statuses[w.id]">{{ t(STATES[hunter.statuses[w.id]!.state]) }}<template v-if="hunter.statuses[w.id]!.message">: {{ reason(hunter.statuses[w.id]!) }}</template></template>
              </div>
            </td>
            <td>{{ limit(w)?.market ? priceText(limit(w)!.market!) : "—" }}<div v-if="limit(w)?.shaky" class="warn dim">{{ t("few on sale") }}</div></td>
            <td><input v-if="w.kind === 'unique'" type="number" min="1" max="99" :value="w.discount" :placeholder="String(h.discount)" :aria-label="t('% under the market')" @change="change(w.id, { discount: numberOf($event) })" /></td>
            <td><input type="number" min="0" :value="w.maxExalted" :aria-label="t('Or top price (ex)')" @change="change(w.id, { maxExalted: numberOf($event) })" /></td>
            <td class="good">{{ limit(w) ? priceText(limit(w)!.top) : "—" }}</td>
            <td><button class="small" :aria-label="t('Remove {name}', { name: w.name })" @click="save({ watches: h.watches.filter((x) => x.id !== w.id) })">{{ t("Remove") }}</button></td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else class="dim">{{ t("Nothing hunted yet: add an item below.") }}</p>

    <div class="box">
      <div class="row">
        <input v-model="text" type="search" :placeholder="t('Add a unique: Headhunter…')" :aria-label="t('Add a unique')" />
        <select v-if="trades.length" :aria-label="t('Add a saved trade')" @change="addSaved">
          <option value="">{{ t("Or add a saved trade…") }}</option>
          <option v-for="e in trades" :key="e.id" :value="e.id">{{ e.name }}</option>
        </select>
      </div>
      <div class="row picks">
        <button v-for="u in found" :key="u.page + u.base" class="small" @click="add({ kind: 'unique', name: u.name, base: u.base })">+ {{ u.name }} <span class="dim">{{ u.base }} · {{ priceText(u.exalted) }}</span></button>
        <span v-if="!found.length" class="dim">{{ uniques.loading ? t("Loading prices…") : t("Nothing found.") }}</span>
      </div>
    </div>

    <h2>{{ t("Deals found") }}</h2>
    <div v-if="hunter.deals.length" class="scroll">
      <table>
        <thead><tr><th>{{ t("Item") }}</th><th>{{ t("Price") }}</th><th>{{ t("Market") }}</th><th>{{ t("Possible gain") }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="d in hunter.deals" :key="d.id">
            <td>
              <span class="dim">{{ time(d.at) }}</span> <strong>{{ d.title }}</strong> <span class="dim">{{ d.base }} · {{ d.seller }}</span>
              <span v-if="d.corrupted" class="bad"> {{ t("corrupted") }}</span>
              <div v-if="d.travel && d.travel !== 'sent'" class="bad">{{ t(d.travel) }}</div>
            </td>
            <td>{{ formatPrice(d.amount) }} {{ currencyName(d.currency) }}</td>
            <td>{{ d.market ? priceText(d.market) : "—" }}</td>
            <td class="good">{{ d.gain ? priceText(d.gain) : "—" }}</td>
            <td class="actions"><button class="small primary" @click="travel(d)">{{ d.travel === "sent" ? t("Travel again") : t("Travel") }}</button></td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else class="dim">{{ t("The offers told since Garimpo started show here.") }}</p>
  </section>
</template>

<style scoped>
.state { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; color: #f0a65a; }
.state.watching { color: #6fd08c; border-color: #6fd08c; }
.state .main { background: #f2b84b; border-color: #f2b84b; color: #0a1416; font-weight: 600; }
.picks { margin: 0; gap: .4rem; }
input[type="search"] { width: 18rem; }
</style>
