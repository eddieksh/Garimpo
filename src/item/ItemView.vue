<script setup lang="ts">
// The page of an item: what it is, how it compares with the user's own, its modifiers, and what crafting
// could make of it.
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { describeBench, NONE_APPLIES, NO_RELICS, useBench } from "../craft/bench";
import { BASIC_CURRENCIES, type CurrencyId } from "../craft/currencies";
import CurrencyBar from "../craft/CurrencyBar.vue";
import CurrencyUse from "../craft/CurrencyUse.vue";
import UtilityCrafts from "../craft/UtilityCrafts.vue";
import { modData } from "../data/mod-data";
import { t } from "../i18n/i18n";
import type { ItemSection } from "../options/settings";
import { debugLog, debugState } from "../shell/debug";
import AffixSide from "./AffixSide.vue";
import { baseTooltip } from "./base-tooltip";
import GameTerms from "./GameTerms.vue";
import { itemScore, verdict } from "./gear-score";
import { lacksDetails, type CopiedItem } from "./item";
import ItemFacts from "./ItemFacts.vue";
import MyGear from "./MyGear.vue";
import { findBaseName } from "./pools";
import { gradeColourOf, itemGrades, modTypes, type ItemRules } from "./tier-rules";

const props = withDefaults(
  defineProps<{
    item: CopiedItem;
    /** As the game copied it. Without it, it can't be saved as the user's gear. */
    itemText?: string;
    /** Prefixes and suffixes side by side: 2. */
    columns?: number;
    hidden?: ItemSection[];
    currencyBar?: boolean;
    defaultCurrencies?: CurrencyId[];
    multiCurrency?: boolean;
    showChances?: boolean;
    /** The currencies in which prices are said. */
    priceUnits?: string[];
    /** The item check. None: it is off. */
    rules?: ItemRules;
    /** None: no score. */
    scoreLevels?: Parameters<typeof verdict>[1];
    myGear?: Record<string, string>;
    weaponSets?: "swap" | "both";
    activeSet?: 1 | 2;
    /** The user's gear is offered to compare with; `compareNow`: that is what was asked for. */
    compare?: boolean;
    compareNow?: boolean;
  }>(),
  { columns: 1, defaultCurrencies: () => BASIC_CURRENCIES, hidden: () => [], priceUnits: () => [] },
);
const emit = defineEmits<{
  /** The page may be taller, or shorter. */
  layout: [];
  /** To the option this text finds. */
  openOption: [search: string];
  rules: [rules: ItemRules];
  saveGear: [slot: string, text: string];
  /** What colours the overlay: the marks of the item's modifiers, and its score's. */
  frame: [colours: { grade?: string; score?: string } | null];
}>();

const say = (text: string) => text;
const POOL_OPTION = say("Possible mods (Can roll…)");
const hides = (section: ItemSection) => props.hidden.includes(section);

const bench = useBench(() => ({
  item: props.item, defaults: props.defaultCurrencies, several: props.multiCurrency, chances: props.showChances, units: props.priceUnits, poolHidden: hides("possible"),
}));
const { relic, pool, itemClass, uses, chosen, omens, idle, poolShown, sides, promised, enchantments, iconOf, costOfPromised } = bench;
watch([chosen, omens, uses, () => props.currencyBar], () => emit("layout"), { flush: "post" });
/** A side without its list, where the user leaves it out. */
const shownSides = computed(() => sides.value.map((side) => (poolShown.value ? side : { ...side, families: [] })));

const base = computed(() => pool.value?.baseName ?? findBaseName(props.item, modData) ?? props.item.baseType);
const kin = computed(() => baseTooltip(base.value));
/** A unique's modifiers are neither prefixes nor suffixes. */
const ownMods = computed(() => (props.item.rarity === "Unique" ? props.item.mods.filter(({ kind }) => kind === "implicit" || kind === "unique") : []));
const plain = (line: string) => line.replace(/\s+[—-]\s+Unscalable Value$/i, "");

const types = computed(() => (props.rules ? modTypes(props.item, modData) : []));
const grades = computed(() => (props.rules ? itemGrades(props.item, modData, props.rules) : []));
const score = computed(() => {
  if (!props.scoreLevels || !props.rules) return undefined;
  const { total, parts } = itemScore(props.item, modData, props.rules);
  // Without a tier known, there is nothing to count.
  if (parts.every((part) => part === undefined)) return undefined;
  const said = verdict(total, props.scoreLevels);
  return { total, parts, label: said?.label, color: said?.color };
});
watch(() => ({ grade: gradeColourOf(grades.value), score: score.value?.color }), (colours) => emit("frame", colours), { immediate: true });
onBeforeUnmount(() => emit("frame", null));

const canCompare = computed(() => props.compare && props.itemText && pool.value && props.item.rarity !== "Currency");

/** What the user should know before reading on. */
const notice = computed((): { text: string; mild?: boolean } | undefined => {
  if (props.item.unidentified && props.item.rarity !== "Normal") return { text: t("Unidentified: its modifiers stay hidden until you identify it, so the free slots below aren't real.") };
  if (lacksDetails(props.item)) return { text: t("Simple copy: affix types and tiers are missing.") };
  if (relic.value) return { text: t(NO_RELICS), mild: true };
  if (!pool.value) return { text: t("Unknown base type: possible mods unavailable.") };
  return idle.value && poolShown.value ? { text: t(NONE_APPLIES), mild: true } : undefined;
});

// The overlay keeps the name in sight, and the currencies under it.
const head = ref<HTMLElement>();
const headHeight = ref(0);
let measure: ResizeObserver | undefined;
onMounted(() => {
  measure = new ResizeObserver(() => { headHeight.value = Math.round(head.value?.getBoundingClientRect().height ?? 0); });
  if (head.value) measure.observe(head.value);
});
onBeforeUnmount(() => measure?.disconnect());

// A report of a problem says what was shown, once it stops changing.
watch(
  [() => props.item, uses, () => debugState.recording],
  (_now, _before, onCleanup) => {
    if (!debugState.recording) return;
    const settled = setTimeout(() => debugLog(() => `shown:\n${describeBench(bench)}`), 300);
    onCleanup(() => clearTimeout(settled));
  },
  { immediate: true },
);
</script>

<template>
  <div class="layout" :style="{ '--head-h': `${headHeight}px` }">
    <article>
      <header ref="head" class="item-head">
        <h2 v-if="item.name">{{ item.name }}</h2>
        <h2 class="base" :class="{ more: kin }" :title="kin">{{ item.rarity === "Magic" ? item.baseType : base }}</h2>
      </header>
      <ItemFacts :item="item" :base="base" :grades="grades" :score="score" :show-dps="!hides('dps')" />
      <MyGear
        v-if="canCompare" :item="item" :text="itemText!" :gear="myGear" :weapon-sets="weaponSets" :active-set="activeSet" :now="compareNow" :score="score?.total" :rules="rules"
        @save="(slot, text) => emit('saveGear', slot, text)" @layout="emit('layout')"
      />
      <p v-if="notice" :class="notice.mild ? 'mild' : 'warning'">{{ notice.text }}</p>

      <template v-if="currencyBar">
        <CurrencyUse v-for="use in uses" :key="use.currency.id" :bench="bench" :use="use" :priced="priceUnits.length > 0" />
        <UtilityCrafts v-if="!relic" :item="item" :item-class="itemClass" :base-name="pool?.baseName" :units="priceUnits" />
      </template>
      <p v-else-if="uses.length" class="picked">
        {{ t("Ticked currencies:") }}
        <img v-for="{ currency } in uses" :key="currency.id" :src="iconOf(currency.id)" :alt="t(currency.name)" :title="t(currency.name)" />
      </p>

      <section v-if="ownMods.length" class="unique">
        <h3>{{ t("Unique modifiers") }}</h3>
        <p v-for="(mod, place) in ownMods" :key="place" :class="mod.kind"><span v-for="line in mod.lines" :key="line"><GameTerms :text="plain(line)" /></span></p>
      </section>
      <div v-else class="sides" :style="{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }">
        <AffixSide
          v-for="side in shownSides" :key="side.key" :bench="bench" :side="side" :rules="rules" :types="types" :grades="grades" :points="score?.parts ?? []"
          @rules="(next) => emit('rules', next)" @layout="emit('layout')"
        />
      </div>

      <section v-if="enchantments.length && !hides('enchants')" class="corrupt">
        <h3>{{ t("Vaal Orb: corruption enchantments") }}</h3>
        <small>{{ t("One of these can be added ({n}):", { n: enchantments.length }) }}</small>
        <p v-for="{ type, tiers } in enchantments" :key="type">{{ tiers[0]!.text }}</p>
      </section>
      <section v-if="promised.length && !hides('essences')">
        <h3>{{ t("Guaranteed modifiers ({n})", { n: promised.length }) }}</h3>
        <ul>
          <li v-for="essence in promised" :key="essence.name + essence.text" :title="essence.name">
            <img :src="essence.icon" alt="" />
            <small class="name">{{ essence.name.replace(/Essence of (the )?/, "") }}</small>
            <small v-if="priceUnits.length" class="price">{{ costOfPromised(essence) ? t("Total: {price}", { price: costOfPromised(essence) }) : t("Total unavailable: one or more prices are missing.") }}</small>
            <small>{{ t(essence.kind ?? "special") }}</small>
            <span>{{ essence.text }}</span>
          </li>
        </ul>
      </section>

      <footer v-if="pool">
        <button v-if="!poolShown" type="button" :title="t('Open the setting')" @click="emit('openOption', t(POOL_OPTION))">{{ t("The possible mods are hidden in the overlay (⚙ Options → Overlay).") }}</button>
        <p v-if="!hides('source')">
          {{ t("Values shown: best tier this item level ({level}) can roll. Hover a line to see every tier.", { level: item.itemLevel ?? "?" }) }}
          {{ t("Data: {source} {version}.", { source: modData.source, version: modData.version }) }}
        </p>
      </footer>
    </article>
    <CurrencyBar v-if="currencyBar" :bench="bench" />
  </div>
</template>

<style scoped>
.layout { display: flex; gap: 0.5em; }
article { flex: 1; min-width: 0; }
h2 { margin: 0; color: #f0d98a; font-size: 1.05em; line-height: 1.25; }
h2.base { color: #eaf0ea; }
h2.more { width: fit-content; text-decoration: underline dotted #46626a; text-underline-offset: 3px; cursor: help; }
h3 { margin: 0.6em 0 0.25em; padding-bottom: 0.15em; border-bottom: 1px solid #2b3d42; font-size: 0.95em; }
p { margin: 0.25em 0; }
.warning { color: #e07a5f; }
.mild { color: #9db0b0; font-size: 0.9em; }
.picked { display: flex; align-items: center; gap: 0.25em; color: #9db0b0; font-size: 0.85em; }
.picked img { width: 1.5em; height: 1.5em; }

.sides { display: grid; column-gap: 1em; }
.unique p { display: flex; flex-direction: column; color: #c9a26a; }
.unique .implicit { color: var(--current-mods, #8888ff); }
.corrupt :is(small, p) { color: #d65a5a; }
.corrupt p { white-space: pre-line; }

ul { margin: 0; padding: 0; list-style: none; }
li { display: flex; gap: 0.45em; margin-bottom: 0.15em; }
li img { flex: none; width: 1.2em; height: 1.2em; }
li small { flex: none; padding-top: 0.1em; color: #9db0b0; }
li .name { min-width: 8.5em; }
li .price { color: #e0c36a; }
li span { color: var(--possible-mods, #c0cdca); white-space: pre-line; }

footer { margin-top: 0.5em; color: #7a8f92; font-size: 0.8em; }
footer button { padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; text-decoration: underline dotted; cursor: pointer; }
footer button:hover { color: #f2b84b; }
</style>
