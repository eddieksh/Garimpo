<script setup lang="ts">
// What pays now, among the recipes whose result is certain, in the currencies each is really traded for; and
// the same sum with the prices the user sees in the game.
import { computed, onUnmounted, reactive, ref, watch } from "vue";
import { modData } from "../data/mod-data";
import { language, t, writeNumber } from "../i18n/i18n";
import { priceText } from "../market/price-text";
import { formatPrice, PRICE_UNITS, prices, type PriceUnit } from "../market/prices";
import { percent, tone } from "../market/rows";
import { errorText } from "../trade/listing";
import type { Idea } from "./ideas";
import { checkedAt, checkIdeas, exchange, ideasNow, keepChecking, payingNow } from "./ideas-now";
import { askLive, EVERY, type Live } from "./live";
import { wholeOrder } from "./order";
import { goldFor, SPREAD, type CheckedIdea, type Verdict, type Way } from "./pairs";
import { inGame, pricesOf, worth } from "./shown-prices";
import { SHORT } from "./told";

defineProps<{ isFollowed: (idea: Idea) => boolean; /** Reads the exchange off the screen. "": it is off. */ readKey: string; /** The live profit is over the game. */ overGame: boolean; /** Told over the game when one begins to look good. */ alerts: boolean }>();
defineEmits<{ follow: [idea: Idea]; overGame: [on: boolean]; alerts: [on: boolean] }>();

const all = ref(false);
const shown = computed(() => (all.value ? ideasNow.value : ideasNow.value.filter(({ verdict }) => verdict !== "loses")));
const signed = (value: number) => `${value < 0 ? "-" : "+"}${priceText(Math.abs(value)) || "0"}`;
const VERDICTS: Record<Verdict, { text: string; tone: string }> = {
  pays: { text: "Pays", tone: "good" },
  check: { text: "Check in the game", tone: "worth" },
  thin: { text: "Tight", tone: "warn" },
  loses: { text: "Loses", tone: "bad" },
};
const inUnit = (amount: number, unit: PriceUnit) => `${formatPrice(amount)} ${SHORT[unit]}`;

// The prices come after this page, and again each hour.
watch(() => prices.snapshot?.fetchedAt, () => void checkIdeas(), { immediate: true });
const stopChecking = keepChecking();
onUnmounted(() => { stopChecking(); close(); });

const partsText = ({ parts }: Idea) => parts.map(({ name, count }) => (count > 1 ? `${count} × ${name}` : name)).join(" + ");
const buyText = (way: Way) => `${way.buy.map((price) => formatPrice(price)).join(" + ")} ${SHORT[way.unit]}`;
const goldText = (gold: number) => writeNumber(Math.round(gold));
const clock = (at: number) => new Date(at).toLocaleTimeString(language.value, { hour: "2-digit", minute: "2-digit" });

// ---- The one open: its prices of this minute, and the user's own

const open = ref("");
const live = reactive({ now: undefined as Live | undefined, before: undefined as number | undefined, asking: false, error: "" });
const mine = reactive({ typed: false, buy: [] as number[], buyIn: "chaos" as PriceUnit, sell: 0, sellIn: "chaos" as PriceUnit, times: 1 });
const rounded = (amount: number) => Number(amount.toPrecision(4));
let timer: ReturnType<typeof setInterval> | undefined;

function close() {
  clearInterval(timer);
  open.value = "";
}
function fill(idea: CheckedIdea) {
  const { unit, buy, sell } = pricesOf(idea);
  Object.assign(mine, { typed: false, buy: buy.map(rounded), buyIn: unit, sell: rounded(sell), sellIn: unit, times: 1 });
}
const opened = computed(() => ideasNow.value.find(({ to }) => to === open.value));
// Read in the game while it is open: that counts more than what was there.
watch(() => opened.value?.real?.all.map(({ at }) => at).join(), (now, before) => {
  if (!now || now === before || !opened.value) return;
  fill(opened.value);
  Object.assign(live, { now: undefined, before: undefined });
  void look(opened.value);
});
function toggle(idea: CheckedIdea) {
  const again = open.value === idea.to;
  close();
  if (again) return;
  open.value = idea.to;
  Object.assign(live, { now: undefined, before: undefined, asking: false, error: "" });
  fill(idea);
  void look(idea);
  timer = setInterval(() => { if (!document.hidden) void look(idea); }, EVERY);
}
async function look(idea: CheckedIdea) {
  const league = prices.snapshot?.league;
  // What was read in the game is the price itself: the site has nothing to add.
  if (!league || live.asking || opened.value?.real?.isWhole) return;
  const isWanted = () => open.value === idea.to && prices.snapshot?.league === league;
  live.asking = true;
  try {
    const rates = Object.fromEntries(PRICE_UNITS.map(({ id }) => [id, worth(id)]));
    // The game's prices may have come again since it was opened.
    const { buy, sell, unit } = pricesOf(opened.value ?? idea);
    const game = [...buy, sell].map((price) => price * worth(unit));
    const found = await askLive(idea, game, league, rates, (name) => modData.exchange?.[name]);
    if (!isWanted()) return;
    live.error = "";
    live.before = live.now?.margin;
    live.now = found;
    // What the user typed stays.
    if (!mine.typed) Object.assign(mine, { buy: found.seen.slice(0, -1).map(({ price }) => rounded(price / worth(mine.buyIn))), sell: rounded(found.sale / worth(mine.sellIn)) });
  } catch (error) {
    if (isWanted()) live.error = errorText(error);
  } finally {
    if (isWanted() || !open.value) live.asking = false;
  }
}
/** Some seller's price counted. Without any, what is there are the averages, which are shown as such. */
const siteCounts = computed(() => !!live.now?.seen.some(({ site, isFar }) => site !== undefined && !isFar));
const moved = computed(() => (live.now && live.before !== undefined ? live.now.margin - live.before : 0));

const sum = ({ parts }: Idea) => {
  const times = Math.max(Math.round(mine.times) || 1, 1);
  const one = parts.reduce((all, { count }, place) => all + (mine.buy[place] || NaN) * count, 0);
  const cost = one * times * worth(mine.buyIn), sale = mine.sell * times * worth(mine.sellIn);
  if (!(cost > 0) || !(sale > 0)) return undefined;
  const gold = goldFor(parts.map(({ name, count }) => ({ name, count: count * times })), mine.sell * times, mine.sellIn);
  // With one thing to buy, the price at which nothing is left.
  const most = parts.length === 1 ? sale / times / parts[0]!.count / worth(mine.buyIn) : undefined;
  return { times, cost, sale, profit: sale - cost, margin: (sale / cost - 1) * 100, most, gold };
};
/** Whole numbers to type in the game, when all is in one currency. */
const orderOf = ({ parts }: Idea) => (mine.buyIn === mine.sellIn && parts.every((_, place) => mine.buy[place]! > 0) && mine.sell > 0 ? wholeOrder(parts, mine.buy, mine.sell, mine.buyIn) : undefined);
</script>

<template>
  <section v-if="ideasNow.length || exchange.loading || exchange.failed" class="ideas">
    <div class="row head">
      <h2>{{ t("Worth checking now") }}</h2>
      <span v-if="exchange.loading" class="dim">{{ t("Checking the price in each currency…") }}</span>
      <template v-else>
        <span v-if="checkedAt" class="dim">{{ t("Prices asked at {time}", { time: clock(checkedAt) }) }}</span>
        <button class="small again" @click="checkIdeas(true)">{{ t("Check again") }}</button>
      </template>
      <button class="small over-game" :aria-pressed="overGame" @click="$emit('overGame', !overGame)">{{ overGame ? t("Hide it from the game") : t("Show it live over the game") }}</button>
    </div>
    <p class="dim">{{ t("Recipes whose result is certain. Prices are poe.ninja's averages of the last trades: who sells at once in the game may get much less. The profit is only sure after reading the prices in the game.") }}</p>
    <p><label class="alert-me"><input type="checkbox" :checked="alerts" @change="$emit('alerts', ($event.target as HTMLInputElement).checked)" /> {{ t("Alert me over the game when a recipe becomes worth checking") }}</label></p>
    <p v-if="exchange.failed" class="bad">{{ t("Some prices didn't come: their recipes aren't shown.") }}</p>
    <p v-if="ideasNow.length && !payingNow.length" class="warn">{{ t("None pays for sure at the moment: the differences are smaller than what buying and selling take.") }}</p>
    <div v-if="shown.length" class="scroll">
      <table>
        <thead><tr><th>{{ t("Recipe") }}</th><th>{{ t("Buy each for") }}</th><th>{{ t("Sells for") }}</th><th>{{ t("Profit") }}</th><th class="extra">{{ t("Paid on") }}</th><th class="extra">{{ t("Activity") }}</th><th></th></tr></thead>
        <tbody v-for="idea in shown" :key="idea.to">
          <tr>
            <td>{{ partsText(idea) }} → <strong>{{ idea.to }}</strong><small v-if="idea.where" class="dim where">{{ t(idea.where) }}</small></td>
            <td class="price" :data-of="t('Buy each for')">{{ buyText(pricesOf(idea)) }}</td>
            <td class="price" :data-of="t('Sells for')">{{ inUnit(pricesOf(idea).sell, idea.ways[0]!.unit) }}</td>
            <td><span class="verdict" :class="VERDICTS[idea.verdict].tone">{{ t(VERDICTS[idea.verdict].text) }}</span> {{ signed(idea.profit) }} <span class="margin">{{ percent(idea.margin) }}</span></td>
            <td class="extra">{{ t("{n} of {of} days", { n: idea.ways[0]!.paid, of: idea.ways[0]!.days }) }}</td>
            <td class="dim extra">{{ t("{price} an hour", { price: priceText(idea.volume) }) }}</td>
            <td><button class="small check" :aria-expanded="open === idea.to" @click="toggle(idea)">{{ t("Check") }}</button></td>
          </tr>
          <tr v-if="open === idea.to" class="more-of-it">
            <td colspan="7">
              <h3>{{ t("In the game's exchange") }}</h3>
              <ul class="plain ways game">
                <li v-for="one in inGame(idea)" :key="one.name">
                  {{ t(one.buying ? "Buy: I Want {want}, I Have {have}" : "Sell: I Want {want}, I Have {have}", { want: one.want, have: one.have }) }} · <strong>{{ one.ratio }}</strong>
                  <span v-if="one.at" class="good">{{ " " }}✓ {{ t("read in the game at {time}", { time: clock(one.at) }) }}</span>
                  <span v-else class="warn">{{ " " }}{{ t("an average, not read yet") }}</span>
                </li>
              </ul>
              <p v-if="!idea.real?.isWhole" class="tip">{{ readKey ? t("For the real profit, open each of these in the game's exchange and press {key}: Garimpo reads the Market Ratio.", { key: readKey }) : t("Turn on “Read the screen” in Options → Experimental to read the Market Ratio in the game.") }}</p>
              <template v-for="order in [orderOf(idea)]" :key="`order-${idea.to}`">
                <p v-if="order" class="order">
                  {{ t("To type:") }} <template v-for="(one, place) in order.buy" :key="one.name">{{ place ? " + " : " " }}<strong>{{ one.count }} {{ one.name }}</strong> {{ t("for") }} <strong>{{ inUnit(one.pay, mine.buyIn) }}</strong></template>
                  → <strong>{{ order.times }} {{ idea.to }}</strong> {{ t("for") }} <strong>{{ inUnit(order.get, mine.sellIn) }}</strong>{{ " = " }}<strong class="good">+{{ inUnit(order.profit, mine.buyIn) }} ({{ percent((order.profit / order.cost) * 100) }})</strong><span v-if="order.gold" class="dim">{{ " · " }}{{ t("{gold} gold in the exchange", { gold: goldText(order.gold) }) }}</span>
                </p>
                <p v-else-if="opened" class="bad">{{ t("At these prices no whole number pays in one currency.") }}</p>
              </template>
              <template v-if="!idea.real?.isWhole">
              <p class="live">
                <span class="lamp" :class="{ on: live.now && !live.error }"></span>
                <strong>{{ t("On the trade site") }}</strong>{{ " " }}
                <span v-if="live.now && !siteCounts" class="warn">{{ t("at {time}: nobody sells near the real price. Only the game's exchange tells.", { time: clock(live.now.at) }) }}</span>
                <template v-else-if="live.now">
                  {{ t("at {time}: costs {cost}, sells for {sale}", { time: clock(live.now.at), cost: priceText(live.now.cost), sale: priceText(live.now.sale) }) }}
                  <strong :class="live.now.margin >= SPREAD ? 'good' : live.now.margin > 0 ? 'warn' : 'bad'">{{ percent(live.now.margin) }}</strong>
                  <span v-if="Math.abs(moved) >= 0.1" class="moved" :class="moved > 0 ? 'good' : 'bad'">{{ moved > 0 ? "▲" : "▼" }} {{ t("was {margin}", { margin: percent(live.before!) }) }}</span>
                </template>
                <span v-else-if="live.asking" class="dim">{{ t("Asking the trade site…") }}</span>
                <span v-if="live.error" class="bad" role="alert">{{ live.error }}</span>
              </p>
              <p class="dim">{{ t("Asked again each minute while this is open. Each thing counts at the cheaper of what sellers ask on the trade site and what the game's exchange has been paying.") }}</p>
              <ul v-if="live.now" class="plain ways seen">
                <li v-for="one in live.now.seen" :key="one.name">
                  {{ one.name }}: {{ one.site === undefined ? t("nobody sells it on the site") : t("{price} on the site", { price: priceText(one.site) }) }}{{ " · " }}{{ t("{price} in the game", { price: priceText(one.game) }) }}
                  <span v-if="one.isFar" class="warn">{{ t("the site's price is far from the real one: not used") }}</span>
                </li>
              </ul>
              </template>
              <p class="dim">{{ t("Averages of poe.ninja:") }}</p>
              <ul class="plain ways">
                <li v-for="way in idea.ways" :key="way.unit">{{ t("In {currency}: {buy} each, sells for {sell}", { currency: SHORT[way.unit], buy: buyText(way), sell: inUnit(way.sell, way.unit) }) }} <span :class="way.margin >= SPREAD ? 'good' : way.margin > 0 ? 'warn' : 'bad'">{{ percent(way.margin) }}</span><span v-if="way.gold" class="dim">{{ " · " }}{{ t("{gold} gold in the exchange", { gold: goldText(way.gold) }) }}</span></li>
                <li v-if="idea.change !== undefined">{{ t("Price of the result in 7 days:") }} <span :class="tone(idea.change)">{{ percent(idea.change) }}</span></li>
              </ul>
              <p>{{ t("Or type the prices you see in the game's exchange:") }}</p>
              <div class="row" @input="mine.typed = true">
                <label v-for="(part, place) in idea.parts" :key="part.name">{{ idea.parts.length > 1 ? part.name : t("I pay") }} <input v-model.number="mine.buy[place]" class="buy" type="number" min="0" step="any" /> <template v-if="idea.parts.length === 1">{{ t("each") }}</template></label>
                <select v-model="mine.buyIn" :aria-label="t('Currency')"><option v-for="u in PRICE_UNITS" :key="u.id" :value="u.id">{{ SHORT[u.id] }}</option></select>
                <label>{{ t("I sell for") }} <input v-model.number="mine.sell" class="sell" type="number" min="0" step="any" /><select v-model="mine.sellIn" :aria-label="t('Currency')"><option v-for="u in PRICE_UNITS" :key="u.id" :value="u.id">{{ SHORT[u.id] }}</option></select></label>
              </div>
              <div class="row"><label>{{ t("How many I make") }} <input v-model.number="mine.times" class="times" type="number" min="1" step="1" /></label></div>
              <template v-for="result in [sum(idea)]" :key="idea.to">
                <p v-if="result" class="result">
                  {{ t("Cost {cost}, sale {sale}:", { cost: priceText(result.cost), sale: priceText(result.sale) }) }} <strong :class="result.profit > 0 ? 'good' : 'bad'">{{ signed(result.profit) }} ({{ percent(result.margin) }})</strong>
                  <template v-if="result.gold">{{ " · " }}{{ t("{gold} gold in the exchange", { gold: goldText(result.gold) }) }}</template>
                  <template v-if="result.most"><br />{{ t("Above {price} each there is no profit.", { price: inUnit(result.most, mine.buyIn) }) }}</template>
                </p>
              </template>
              <span v-if="isFollowed(idea)" class="good">{{ t("In my crafts") }}</span><button v-else class="small follow" @click="$emit('follow', idea)">{{ t("Follow") }}</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="shown.length" class="dim">{{ t("Pays: at the prices you read in the game. Check in the game: it pays by the averages, but only the Market Ratio tells. Tight: by less than what buying and selling take.") }}</p>
    <button v-if="ideasNow.some(({ verdict }) => verdict === 'loses')" class="small more" :aria-pressed="all" @click="all = !all">{{ all ? t("Hide those that lose") : t("See those that lose too") }}</button>
  </section>
</template>

<style scoped>
.head { margin: 1.1rem 0 .3rem; }
.head h2 { margin: 0; }
.margin { font-size: .85em; opacity: .85; display: inline-block; }
.verdict { font-weight: 600; margin-right: .4rem; }
.ideas { container-type: inline-size; }
.ideas td:first-child { min-width: 10rem; white-space: normal; }
@container (max-width: 62rem) { .extra { display: none; } }
@container (max-width: 47rem) {
  .ideas thead { display: none; }
  .ideas tr { display: flex; flex-wrap: wrap; align-items: baseline; gap: .1rem .8rem; padding: .35rem 0; border-bottom: 1px solid #22343a; }
  .ideas td { border: 0; padding: .1rem 0; text-align: left; }
  .ideas td.extra { display: none; }
  .ideas .more-of-it td { box-sizing: border-box; min-width: 0; max-width: 100%; padding: .7rem .8rem; }
  .ideas td:first-child { flex: 1 0 100%; }
  .ideas .price::before { content: attr(data-of) " "; color: #8fa5a3; }
}
.more { margin-top: .2rem; }
.tool .more-of-it td { white-space: normal; background: #17262a; padding: .7rem .8rem; }
.where { display: block; }
.worth { color: #7cc4ff; }
.more-of-it h3 { margin: 0 0 .3rem; color: #f2b84b; font-size: 1em; }
.tip { color: #9fd3ff; }
.order { padding: .45rem .6rem; border: 1px solid #35505a; border-radius: 6px; background: #101d21; }
.lamp { display: inline-block; width: .55rem; height: .55rem; border-radius: 50%; background: #55696c; margin-right: .2rem; }
.lamp.on { background: #6fd08c; }
.moved { margin-left: .3rem; font-size: .9em; }
.ways { margin-bottom: .6rem; }
.result { font-variant-numeric: tabular-nums; }
</style>
