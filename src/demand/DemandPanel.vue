<script setup lang="ts">
// What to craft, by what leaves the trade site fastest: kinds of items, and the modifiers of those that went.
import { computed, ref } from "vue";
import { openUrl } from "@tauri-apps/plugin-opener";
import { priceText } from "../market/price-text";
import { remembered } from "../shell/remembered";
import { saveSettings, type Settings } from "../options/settings";
import { language, t } from "../i18n/i18n";
import { optionText, statText } from "../trade/site-lists";
import { tradeUrl } from "../trade/trade-query";
import { ENOUGH, KINDS, SPAN, demandOf, demandSearch, nextLook, type Demand } from "./demand";
import { demand } from "./service";
import "../ui/tools.css";

const props = defineProps<{ settings: Settings }>();
const emit = defineEmits<{ saved: [Settings] }>();
const order = remembered("demandOrder", "speed");
const rows = computed(() => {
  const all = demandOf(demand.data);
  return order.value === "price" ? all.sort((a, b) => (b.price ?? 0) - (a.price ?? 0)) : all;
});
/** The kind whose examples are open. */
const shown = ref("");
const following = computed(() => demand.data.samples.reduce((sum, { todo }) => sum + todo.length, 0));
const next = computed(() => {
  const at = nextLook(demand.data);
  return at === undefined ? "" : new Date(Math.max(at, Date.now())).toLocaleTimeString(language.value, { hour: "2-digit", minute: "2-digit" });
});
const lasted = (hours: number) => (hours < 1 ? `${Math.max(1, Math.round(hours * 60))} min` : `${Math.round(hours)} h`);
const sampled = computed(() => new Set([...demand.data.samples, ...demand.data.outcomes].map(({ kind }) => kind)).size);
const percent = (share: number) => `${Math.round(share * 100)}%`;
const kindName = (kind: string) => t(optionText("type_filters", "category", kind));
async function turn(on: boolean) {
  emit("saved", await saveSettings({ demandTracker: on }));
}
/** As the site has them now, with the modifiers most wanted: what one would compete with. */
function open({ kind, wanted }: Demand) {
  const search = demandSearch(kind);
  const stats = wanted.slice(0, 2).map(({ stat }) => ({ id: `explicit.stat_${stat}`, disabled: false }));
  if (stats.length) search.query.stats = [{ type: "and", filters: stats }];
  delete search.query.filters.trade_filters.filters.indexed;
  search.sort = { price: "asc" };
  void openUrl(tradeUrl(search as never, demand.data.league));
}
</script>

<template>
  <section class="tool demand">
    <h1>{{ t("In demand") }} <span class="dim">{{ demand.data.league }}</span></h1>
    <p class="dim">{{ t("What to craft to sell fast. Garimpo follows rare items just listed for 1 to 50 Divine Orbs and measures how fast they leave the market.") }}</p>
    <p><label class="track"><input type="checkbox" :checked="props.settings.demandTracker" @change="turn(($event.target as HTMLInputElement).checked)" /> {{ t("Track demand while Garimpo is open") }}</label></p>
    <p v-if="demand.problem" class="bad">{{ demand.problem }}</p>
    <template v-if="props.settings.demandTracker">
      <p v-if="sampled < KINDS.length" class="dim" role="status">{{ t("Listing offers to follow: {n} of {all} kinds of items.", { n: sampled, all: KINDS.length }) }}</p>
      <p v-else-if="following" class="dim">{{ t("Following {n} offers. Next look at {time}.", { n: following, time: next }) }}</p>
      <p v-if="!rows.length" class="warn">{{ t("The first results come about an hour after it is turned on, and take about a day to be reliable. Garimpo can be closed meanwhile: it goes on from there.") }}</p>
    </template>
    <p v-if="rows.length"><label>{{ t("Sort by") }}
      <select v-model="order"><option value="speed">{{ t("Leave fastest") }}</option><option value="price">{{ t("Price of those gone") }}</option></select>
    </label></p>
    <div v-if="rows.length" class="scroll">
      <table>
        <thead><tr><th>{{ t("Item") }}</th><th>{{ t("Leave in {hours} hours", { hours: SPAN }) }}</th><th>{{ t("Price of those gone") }}</th><th class="why">{{ t("What those gone have more than the others") }}</th><th></th></tr></thead>
        <tbody v-for="row in rows" :key="row.kind">
          <tr>
            <td><strong>{{ kindName(row.kind) }}</strong></td>
            <td>
              <span v-if="row.gone >= ENOUGH" class="share good">{{ percent(row.share) }}</span>
              <span class="dim note">{{ t("{gone} of {of} so far", { gone: row.gone, of: row.of }) }}</span>
              <span v-if="row.gone < ENOUGH" class="warn note">{{ t("still few to be sure") }}</span>
            </td>
            <td>{{ row.price === undefined ? "—" : priceText(row.price) }}</td>
            <td class="why">
              <ul v-if="row.wanted.length"><li v-for="one in row.wanted" :key="one.stat">{{ statText(`explicit.stat_${one.stat}`) }} <span class="dim">{{ t("{gone} against {left}", { gone: percent(one.gone), left: percent(one.left) }) }}</span></li></ul>
              <span v-else class="dim">{{ t("Too few gone to tell") }}</span>
            </td>
            <td class="does">
              <button v-if="row.examples.length" class="small" :aria-expanded="shown === row.kind" @click="shown = shown === row.kind ? '' : row.kind">{{ t("What went") }}</button>
              <button class="small" @click="open(row)">{{ t("See on the site") }}</button>
            </td>
          </tr>
          <tr v-if="shown === row.kind" class="went">
            <td colspan="5">
              <ul class="examples">
                <li v-for="(one, place) in row.examples" :key="place">
                  <strong>{{ one.item!.base }}</strong> <span v-if="one.item!.ilvl" class="dim">{{ `ilvl ${one.item!.ilvl}` }}</span>
                  <span class="note"><span class="good">{{ priceText(one.price) }}</span> <span class="dim">{{ t("gone in {time}", { time: lasted(one.hours) }) }}</span></span>
                  <span v-for="(line, at) in one.item!.lines" :key="at" class="line"><span v-if="line.tier" class="tier">{{ line.tier }}</span>{{ line.text }}</span>
                </li>
              </ul>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="rows.length" class="dim">{{ t("The site doesn't tell what was sold: an owner may also have taken an item back. Compare the kinds with one another, and check the price before crafting.") }}</p>
  </section>
</template>

<style scoped>
.track { cursor: pointer; }
.share { font-weight: 600; margin-right: .4rem; }
.note { display: block; font-size: .85em; }
.demand .why { width: 45%; }
li .dim { white-space: nowrap; }
.demand .does { white-space: normal; width: 7.5rem; }
.does button { display: block; width: 100%; }
.does button + button { margin-top: .3rem; }
.demand .went td { text-align: left; white-space: normal; background: #13252a; }
.examples { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(17rem, 100%), 1fr)); gap: .6rem; }
.examples li { padding: .5rem .7rem; border: 1px solid #2b3d42; border-radius: 6px; background: #17262a; overflow-wrap: anywhere; }
.line { display: block; font-size: .9em; padding-left: 1.9rem; text-indent: -1.9rem; }
.tier { display: inline-block; min-width: 1.9rem; text-indent: 0; color: #f2b84b; font-size: .9em; }
ul { margin: 0; padding: 0; list-style: none; }
.demand { container-type: inline-size; }
.demand td { vertical-align: top; }
.demand .why { text-align: left; white-space: normal; padding-left: 1.2rem; }
.demand th { white-space: normal; vertical-align: bottom; }
@container (max-width: 50rem) {
  .demand thead { display: none; }
  .demand tr { display: flex; flex-wrap: wrap; align-items: baseline; gap: .1rem .9rem; padding: .4rem 0; border-bottom: 1px solid #22343a; }
  .demand td { border: 0; padding: .1rem 0; text-align: left; }
  .demand .does { width: auto; }
  .does button { display: inline-block; width: auto; }
  .does button + button { margin: 0 0 0 .4rem; }
  .demand .went td { flex: 1 0 100%; box-sizing: border-box; padding: .5rem; }
  .demand .why { flex: 1 0 100%; order: 1; box-sizing: border-box; width: auto; }
}
</style>
