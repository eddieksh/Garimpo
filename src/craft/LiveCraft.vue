<script setup lang="ts">
// The profit of one recipe, kept over the game in the floating bar. The averages come again by themselves; the real
// prices come from the game's exchange, each at the user's press of a key, and the recipe shown follows what was read.
import { computed, onUnmounted, ref, watch } from "vue";
import { NAMES_KEY } from "../options/keys";
import type { Settings } from "../options/settings";
import { t } from "../i18n/i18n";
import { formatPrice, prices, refreshPrices } from "../market/prices";
import { percent } from "../market/rows";
import { checkIdeas, exchange, ideasNow, keepChecking } from "./ideas-now";
import { wholeOrder } from "./order";
import type { CheckedIdea, Verdict } from "./pairs";
import { LASTS, seen } from "./seen-prices";
import { inGame, pricesOf } from "./shown-prices";
import { SHORT } from "./told";

const props = defineProps<{ settings: Settings; /** The bar is on the screen. */ visible: boolean }>();

const VERDICTS: Record<Verdict, { text: string; tone: string }> = {
  pays: { text: "Pays", tone: "good" },
  check: { text: "Check in the game", tone: "worth" },
  thin: { text: "Tight", tone: "warn" },
  loses: { text: "Loses", tone: "bad" },
};
/** Read longer ago, a price is worth reading again. */
const AGEING = 5 * 60_000;

const now = ref(Date.now());
/** The result of the recipe the user went to. "": that of the last price read, or else the best there is. */
const chosen = ref("");
const uses = ({ parts, to }: CheckedIdea, name: string, side: "buy" | "sell") => (side === "sell" ? to === name : parts.some((part) => part.name === name));
/** The last one read, not long ago: its recipe is what the user is looking at. */
const last = computed(() => Object.entries(seen.league === prices.snapshot?.league ? seen.items : {})
  .flatMap(([name, { buy, sell }]) => [...(buy ? [{ name, side: "buy" as const, at: buy.at }] : []), ...(sell ? [{ name, side: "sell" as const, at: sell.at }] : [])])
  .filter(({ at }) => now.value - at < LASTS).sort((a, b) => b.at - a.at)[0]);
const ofLast = computed(() => (last.value ? ideasNow.value.find((one) => uses(one, last.value!.name, last.value!.side))?.to : undefined));
const wanted = computed(() => chosen.value || ofLast.value);
const list = computed(() => ideasNow.value.filter(({ verdict, to }) => verdict !== "loses" || to === wanted.value));
const idea = computed(() => list.value.find(({ to }) => to === wanted.value) ?? list.value[0]);
function step(by: number) {
  const all = list.value, at = all.findIndex(({ to }) => to === idea.value?.to);
  chosen.value = all[(at + by + all.length) % all.length]?.to ?? "";
}
watch(() => last.value?.at, (at, before) => {
  const read = last.value;
  if (!read || (before && at! < before)) return;
  // A thing may be bought for one recipe and for another: the one on the screen stays.
  if (!idea.value || !uses(idea.value, read.name, read.side)) chosen.value = ofLast.value ?? chosen.value;
});

const refresh = () => {
  now.value = Date.now();
  if (!props.visible) return;
  void refreshPrices(props.settings.prices);
  void checkIdeas();
};
watch([() => props.visible, () => props.settings.prices.league, () => prices.snapshot?.fetchedAt], refresh, { immediate: true });
// Neither asks for what is still fresh.
const timer = setInterval(refresh, 60_000);
const stopChecking = keepChecking(() => props.visible);
watch(seen, () => { now.value = Date.now(); });
onUnmounted(() => { clearInterval(timer); stopChecking(); });

const minutes = (at: number) => Math.max(Math.floor((now.value - at) / 60_000), 0);
const rows = computed(() => (idea.value ? inGame(idea.value) : []));
const order = computed(() => {
  if (!idea.value) return undefined;
  const { unit, buy, sell } = pricesOf(idea.value);
  const found = wholeOrder(idea.value.parts, buy, sell, unit);
  return found && { ...found, unit: SHORT[unit] };
});
const key = computed(() => {
  const { screenRead, groundOnAlt, shortcuts, prices: { enabled } } = props.settings;
  return !screenRead || !enabled ? "" : groundOnAlt ? NAMES_KEY.label : shortcuts.screenRead.label;
});
/** What to open in the exchange next: what wasn't read, or else what was read first, once it is ageing. */
const next = computed(() => rows.value.find(({ at }) => !at) ?? [...rows.value].sort((a, b) => a.at! - b.at!).find(({ at }) => now.value - at! >= AGEING));
</script>

<template>
  <div class="live-craft" aria-live="polite">
    <template v-if="idea">
      <div class="which">
        <button :aria-label="t('Previous recipe')" @click="step(-1)">‹</button>
        <p>{{ idea.parts.map(({ name, count }) => (count > 1 ? `${count} × ${name}` : name)).join(" + ") }} → <strong>{{ idea.to }}</strong></p>
        <button :aria-label="t('Next recipe')" @click="step(1)">›</button>
      </div>
      <p class="profit" :class="VERDICTS[idea.verdict].tone"><strong>{{ percent(idea.margin) }}</strong> {{ t(VERDICTS[idea.verdict].text) }}</p>
      <ul>
        <li v-for="row in rows" :key="row.name" :class="{ next: row === next }">
          <span class="what">{{ t(row.buying ? "Buy" : "Sell") }}<template v-if="idea.parts.length > 1">{{ " " }}{{ row.name }}</template></span>
          <strong>{{ row.ratio }}</strong>
          <span v-if="row.at" :class="now - row.at < AGEING ? 'good' : 'warn'">{{ minutes(row.at) ? t("game, {n} min ago", { n: minutes(row.at) }) : t("game, now") }}</span>
          <span v-else class="dim">{{ t("average") }}</span>
        </li>
      </ul>
      <p v-if="order && idea.verdict !== 'loses'" class="order">
        <template v-for="one in order.buy" :key="one.name">{{ t("Buy {count} for {pay}", { count: idea.parts.length > 1 ? `${one.count} ${one.name}` : one.count, pay: `${formatPrice(one.pay)} ${order.unit}` }) }}<br /></template>
        {{ t("Sell {count} for {pay}", { count: order.times, pay: `${formatPrice(order.get)} ${order.unit}` }) }} <strong class="good">+{{ formatPrice(order.profit) }}</strong>
      </p>
      <p v-if="!key" class="warn">{{ t("Turn on “Read the screen” in Options → Experimental to read the Market Ratio in the game.") }}</p>
      <p v-else-if="next" class="hint">{{ t("In the exchange, open {want} ← {have} and press {key}", { want: next.want, have: next.have, key }) }}</p>
    </template>
    <p v-else class="dim">{{ exchange.failed || prices.error ? t("The prices didn't come. Trying again soon.") : t("Loading prices…") }}</p>
  </div>
</template>

<style scoped>
.live-craft { width: 262px; box-sizing: border-box; padding: 2px 10px 8px 8px; font-size: 13px; line-height: 1.35; color: #dbe6e2; }
p { margin: 4px 0; }
.which { display: flex; align-items: center; gap: 4px; }
.which p { flex: 1; margin: 0; text-align: center; }
.which button { width: 24px; height: 28px; padding: 0; font: inherit; font-size: 18px; color: #b4c4c3; background: #1b2e33; border: 1px solid #2b3d42; border-radius: 6px; cursor: pointer; }
.which button:hover { color: #fff; background: #20363b; }
.profit { text-align: center; }
.profit strong { font-size: 20px; margin-right: 4px; }
ul { margin: 0; padding: 0; list-style: none; }
li { display: flex; flex-wrap: wrap; gap: 0 8px; padding: 2px 6px; border-left: 2px solid transparent; font-variant-numeric: tabular-nums; }
li.next { border-color: #7cc4ff; }
.what { flex: 1; color: #8fa5a3; }
.order { padding: 5px 7px; border: 1px solid #35505a; border-radius: 6px; background: #101d21; }
.hint, .worth { color: #7cc4ff; }
.good { color: #6fd08c; }
.warn { color: #f2b84b; }
.bad { color: #ff8f80; }
.dim { color: #8fa5a3; }
</style>
