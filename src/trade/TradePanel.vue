<script setup lang="ts">
// The price check: what is asked, what it finds, what that says. A change of what is asked puts the prices away until
// they are asked for again: those shown are always of what is ticked. What there is to change, and which stats start
// ticked, is after Exiled Exchange 2 (docs/EE2-LICENSE.txt).
import { openUrl } from "@tauri-apps/plugin-opener";
import { computed, nextTick, onUnmounted, ref, watch } from "vue";
import { modData } from "../data/mod-data";
import { language, t } from "../i18n/i18n";
import { itemVerdict, type verdict } from "../item/gear-score";
import type { CopiedItem } from "../item/item";
import { classLabel } from "../item/stat-text";
import { gradeColourOf, itemGrades, type ItemRules } from "../item/tier-rules";
import { priceText } from "../market/price-text";
import { uniqueOf } from "../market/unique-prices";
import { uniques } from "../market/uniques";
import AppIcon from "../ui/AppIcon.vue";
import { startFromPriceCheck, type ItemStart } from "./advanced-search";
import { placed, statSayer } from "./asked-stats";
import AskedStatRow from "./AskedStatRow.vue";
import { currencyName } from "./listing";
import NumberChip from "./NumberChip.vue";
import { SEARCH_PRICE_CURRENCIES } from "./offers";
import { usePriceAnswer } from "./price-answer";
import { LISTED } from "./price-check";
import { usePriceQuestion, type Limit } from "./price-question";
import PriceSummary from "./PriceSummary.vue";
import { itemRarity, SALE_TYPES, type TradeOptions } from "./search-options";
import TradeListings from "./TradeListings.vue";
import { tradeUrl, type Preset } from "./trade-query";
import UniqueMarketPrice from "./UniqueMarketPrice.vue";

type Levels = Parameters<typeof verdict>[1];
const props = defineProps<{
  item: CopiedItem;
  options?: Partial<TradeOptions>;
  league: string;
  /** Rules and levels to score the offers by; without them, no score. */
  rules?: ItemRules;
  scoreLevels?: Levels;
  /** And the item itself, for the colour around the overlay. */
  gradeRules?: ItemRules;
  ownLevels?: Levels;
}>();
const emit = defineEmits<{
  back: [];
  craft: [];
  /** The full search form, as this one is now. */
  advanced: [start: ItemStart];
  layout: [];
  frame: [colours: { grade?: string; score?: string } | null];
}>();
const say = (text: string) => text;

// ---- The item's own colours

watch(() => {
  const { item, gradeRules: rules, ownLevels: levels } = props;
  return {
    grade: rules && gradeColourOf(itemGrades(item, modData, rules)),
    score: rules && levels && itemVerdict(item, modData, rules, levels)?.verdict?.color,
  };
}, (colours) => emit("frame", colours), { immediate: true });
onUnmounted(() => emit("frame", null));

// ---- What is asked, and the answer

const question = usePriceQuestion(props);
const { found, asked, anyBase, twoWays, candidates, undecided, named, count, lines } = question;
const priceAnswer = usePriceAnswer(props, question);
const { answer, offers, loading, error, search } = priceAnswer;

/** Once for each item, and each league. */
watch([found, () => props.league], () => {
  priceAnswer.forget();
  if (!undecided.value) search();
}, { immediate: true });
/** The uniques' prices may come after the item: then it is known which it can be. */
watch(candidates, ([only, ...others]) => { if (only && !others.length && !asked.unique) choose(only.name); });

function choose(unique: string) {
  asked.unique = unique;
  search();
}
function openTab(preset: Preset) {
  question.start(preset);
  search();
}
function askLess() {
  question.askLess();
  search();
}
function onlyUsualCurrencies() {
  asked.currency = "exalted_divine";
  search();
}

/** The same on the trade site, in the browser. */
async function openSite() {
  if (!priceAnswer.refuses()) await openUrl(tradeUrl(question.query(), props.league));
}
defineExpose({ search: openSite });
const openAdvanced = () => emit("advanced", startFromPriceCheck(props.item, found.value, asked.picks, question.query()));

// ---- In words

const what = computed(() => {
  const { unique, base, resolved } = found.value;
  if (unique) return named.value.name ?? base;
  if (!resolved) return t(props.item.itemClass);
  if (!anyBase.value || asked.sameBase) return base;
  return t("Any: {kind}", { kind: t(classLabel(modData.bases[base]?.itemClass ?? "") || props.item.itemClass) });
});
/** `sameState` unset: a corrupted item is compared to all, and another to those that aren't. */
const state = computed(() => {
  const { sameState = !props.item.corrupted } = asked.filters;
  if (!sameState) return say("Corrupted or not");
  return props.item.corrupted ? say("Corrupted only") : say("Not Corrupted");
});
function changeState() {
  asked.filters.sameState = asked.filters.sameState === undefined ? !!props.item.corrupted : undefined;
}
const market = computed(() => {
  const { snapshot } = uniques;
  const known = found.value.unique && named.value.name && snapshot?.league === props.league;
  return known ? uniqueOf(snapshot, named.value.name!, found.value.base) : undefined;
});

// ---- The stats

const show = ref({ hidden: false, parts: false });
watch(found, () => { show.value = { hidden: false, parts: false }; });
const sayStat = computed(() => statSayer(props.item, found.value));
const stats = computed(() =>
  placed(lines.value, ({ key }) => !!asked.picks[key]?.checked, show.value).map((line) => sayStat.value(line, asked.picks[line.row.key] ?? { checked: false })));
const countOf = (place: string) => lines.value.filter((line) => line.place === place).length;

// ---- What else

/** Gear for later is worth its price; to wear it now, its level matters. */
const LEVELLING = 75;
const forLevelling = computed(() => !!props.item.requiredLevel && (props.item.itemLevel ?? 100) <= LEVELLING);
const itsRarity = computed(() => itemRarity(props.item));
const canChooseRarity = computed(() => !found.value.unique && itsRarity.value !== "any" && (props.item.rarity !== "Rare" || asked.rarity !== "any"));
const limits = computed(() => question.limits(show.value.hidden));
const toggleLimit = ({ id, own }: Limit) => { asked.filters[id] = asked.filters[id] === undefined ? own : undefined; };

// ---- The window is as high as what is in it

watch(
  () => [
    stats.value.length, limits.value.length, asked.withoutStats, candidates.value.length, market.value?.name, error.value,
    answer.value?.id, answer.value?.listings.length, loading.value,
  ].join("|"),
  () => nextTick(() => emit("layout")),
);
</script>

<template>
  <section class="price-check">
    <header class="item-head">
      <h2>{{ named.name ?? item.baseType }}</h2>
      <UniqueMarketPrice v-if="market" :unique="market" />
    </header>

    <section v-if="candidates.length" class="possible">
      <p>{{ t("Unidentified: which unique is it?") }}</p>
      <button v-for="{ name, exalted } in candidates" :key="name" type="button" class="plain" :class="{ on: asked.unique === name }" @click="choose(name)">{{ name }} <b>{{ priceText(exalted) }}</b></button>
    </section>

    <div v-if="twoWays" class="tabs" role="tablist">
      <button type="button" role="tab" :aria-selected="asked.preset === 'similar'" :title="t('Items worth about the same as this one')" @click="openTab('similar')">{{ t("Similar item") }}</button>
      <button type="button" role="tab" :aria-selected="asked.preset === 'base'" :title="t('This base alone, to craft on')" @click="openTab('base')">{{ t("Base for crafting") }}</button>
    </div>

    <div class="chips">
      <template v-if="!item.gem">
        <button v-if="anyBase" type="button" class="chip what" :class="{ on: asked.sameBase }" :title="t('Click to search this base only, or any item of its kind')" @click="asked.sameBase = !asked.sameBase">{{ what }}</button>
        <span v-else class="chip what">{{ what }}</span>
        <button type="button" class="chip" :class="{ corrupted: item.corrupted }" :title="t('Click to change')" @click="changeState">{{ t(state) }}</button>
        <NumberChip
          v-if="!found.unique && item.itemLevel" :label="t('Item level')" :name="t('Item level minimum')" :most="100" v-bind="asked.itemLevel"
          @toggle="asked.itemLevel.on = !asked.itemLevel.on" @change="(value) => (asked.itemLevel = { on: true, value })"
        />
      </template>
      <NumberChip
        v-if="forLevelling" :label="t('Usable at level')" :most="100" v-bind="asked.usableAt" :title="t('Only items your character can use at the same level: for levelling gear.')"
        @toggle="asked.usableAt.on = !asked.usableAt.on" @change="(value) => (asked.usableAt = { on: true, value })"
      />
      <NumberChip
        v-for="limit in limits" :key="limit.id" :label="t(limit.label)" :value="asked.filters[limit.id] ?? limit.own" :on="asked.filters[limit.id] !== undefined"
        @toggle="toggleLimit(limit)" @change="(value) => (asked.filters[limit.id] = value)"
      />
      <button v-if="canChooseRarity" type="button" class="chip" :class="{ on: asked.rarity !== 'any' }" @click="asked.rarity = asked.rarity === 'any' ? itsRarity : 'any'">{{ t("Only {rarity} items", { rarity: t(item.rarity) }) }}</button>
      <button v-if="lines.length" type="button" class="chip" :class="{ on: count && !asked.withoutStats }" :title="t('Click to search without the stats, then with them again')" @click="asked.withoutStats = !asked.withoutStats">
        {{ asked.withoutStats ? t("Stats ignored") : t("{n} of {total} stats", { n: count, total: stats.filter(({ nested }) => !nested).length }) }}
      </button>
    </div>

    <div v-if="stats.length" :class="{ ignored: asked.withoutStats }">
      <AskedStatRow v-for="stat in stats" :key="stat.key" :stat="stat" @tick="question.tick(stat.key)" @bound="(end, value) => question.bound(stat.key, end, value)" />
    </div>
    <div v-if="countOf('hidden') || countOf('part')" class="switches">
      <label v-if="countOf('hidden')" :title="t('Stats that rarely change the price')"><input v-model="show.hidden" type="checkbox" /> {{ t("Hidden ({n})", { n: countOf("hidden") }) }}</label>
      <label v-if="countOf('part')" :title="t('The modifiers already counted in the rows above')"><input v-model="show.parts" type="checkbox" /> {{ t("Modifiers ({n})", { n: countOf("part") }) }}</label>
    </div>
    <p v-if="found.unknown.length" class="unknown">{{ t("Not on the trade site:") }} {{ found.unknown.join(" · ") }}</p>

    <div class="selects">
      <select v-model="asked.saleType" :aria-label="t('Sale type')" :title="t('Sale type')" @change="search">
        <option v-for="{ id, label } in SALE_TYPES" :key="id" :value="id">{{ t(label) }}</option>
      </select>
      <select v-model="asked.filters.listed" :aria-label="t('Listed within')" :title="t('Listed within')" @change="search">
        <option v-for="{ id, label } in LISTED" :key="id" :value="id">{{ t(label) }}</option>
      </select>
      <select v-model="asked.currency" :aria-label="t('Payment currency')" :title="t('Payment currency')" @change="search">
        <option value="">{{ t("Any currency") }}</option>
        <option v-for="id in SEARCH_PRICE_CURRENCIES" :key="id" :value="id">{{ id === "exalted_divine" ? t("Exalted or Divine") : currencyName(id) }}</option>
      </select>
    </div>
    <div class="ask">
      <button v-if="loading || !answer" type="button" class="primary" :disabled="loading" @click="search">{{ loading ? t("Searching…") : t("Search") }}</button>
      <span v-else>{{ t("{n} found", { n: answer.total.toLocaleString(language) }) }}</span>
      <button type="button" class="plain" :title="t('Search on the trade site (opens your browser)')" @click="openSite">{{ t("Trade site") }} <AppIcon name="external-link" /></button>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <template v-if="answer">
      <PriceSummary :price-answer="priceAnswer" :note="item.note" @ask-less="askLess" @usual-currencies="onlyUsualCurrencies" />
      <TradeListings
        v-if="offers.length" titled :listings="offers" :show-level="!found.unique" :league="league" :query="question.query" :rules="rules" :item-class="item.itemClass" :score-levels="scoreLevels"
        @layout="emit('layout')" @error="(text) => (error = text)"
      />
    </template>

    <footer>
      <button type="button" class="plain craft-open" :title="t('Every crafting method, simulated on this item.')" @click="emit('craft')"><AppIcon name="hammer" /> {{ t("Advanced Crafting") }}</button>
      <button type="button" class="plain trading-open" :title="t('Every filter of the trade site, from this search.')" @click="openAdvanced"><AppIcon name="search" /> {{ t("Advanced Trading") }}</button>
      <button type="button" class="plain back" @click="emit('back')">{{ t("Back to the mods") }}</button>
    </footer>
  </section>
</template>

<style scoped>
.price-check { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.45rem; }
/* The overlay's own buttons are over its right end. */
header { min-height: 1.95rem; }
h2 { margin: 0; color: #ffcf70; font-size: 1.1em; }
p { margin: 0; }
button { font: inherit; cursor: pointer; }

.plain { padding: 0.2rem 0.6rem; border: 1px solid #2b3d42; border-radius: 4px; background: #17262a; color: #c0cdca; font-size: 0.85em; }
.plain:hover, button:focus-visible { border-color: #f2b84b; }
.plain.on { border-color: #6fd08c; color: #6fd08c; }
.possible { display: flex; flex-wrap: wrap; gap: 0.3rem; }
.possible p { flex: 1 0 100%; font-size: 0.9em; }
.possible b { color: #ffcf70; }

.tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 2px; padding: 2px; border-radius: 5px; background: #0f1b1e; }
.tabs button { padding: 0.2rem; border: 0; border-radius: 4px; background: none; color: #84989a; font-size: 0.88em; }
.tabs [aria-selected="true"] { background: #1d4034; color: #6fd08c; font-weight: 600; }

.chips { display: flex; flex-wrap: wrap; gap: 0.3rem; }
.chip { display: inline-flex; align-items: center; padding: 0.15rem 0.65rem; border: 1px solid #22353a; border-radius: 5px; background: #0f1b1e; color: #9db0b0; font-size: 0.82em; }
button.chip:hover { border-color: #5d7a80; }
.what { color: #eaf0ea; font-weight: 600; }
.chip.on { border-color: #6fd08c; color: #eaf0ea; }
.corrupted { color: #ff8a7a; }

.ignored { opacity: 0.4; }
.switches { display: flex; gap: 1.1rem; color: #9db0b0; font-size: 0.82em; }
.switches label { display: flex; align-items: center; gap: 0.3rem; cursor: pointer; }
.switches input { margin: 0; accent-color: #6fd08c; }
.unknown { color: #84989a; font-size: 0.75em; }

.selects { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.3rem; }
.selects select { padding: 0.15rem 0.2rem; border: 1px solid #2b3d42; border-radius: 4px; background: #0f1b1e; color: #c0cdca; font: inherit; font-size: 0.8em; }
.ask { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 0.5rem; font-size: 0.95em; }
.primary { padding: 0.35rem; border: 1px solid #6fd08c; border-radius: 4px; background: #1d4034; color: #6fd08c; font-weight: 700; }
.primary:disabled { opacity: 0.7; cursor: progress; }
.error { color: #ff8a7a; font-size: 0.85em; }

footer { display: flex; flex-wrap: wrap; gap: 0.3rem; padding-top: 0.45rem; border-top: 1px solid #2b3d42; }
.back { margin-left: auto; }
</style>
