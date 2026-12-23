<script setup lang="ts">
// How the price check searches the trade site: what it asks for, and what is ticked when it opens.
import { computed, ref } from "vue";
import { t } from "../i18n/i18n";
import { DEFAULT_TRADE_OPTIONS, SALE_TYPES } from "../trade/search-options";
import { numberIn, textIn } from "../ui/field";
import "./form.css";
import OneOf from "./OneOf.vue";
import type { SaleType, Settings } from "./settings";
import TradeLoginSettings from "./TradeLoginSettings.vue";
import { useSettings } from "./use-settings";

type Trade = Settings["trade"];
const say = (text: string) => text;
const { settings, error, save } = useSettings();
const trade = computed<Trade>(() => ({ ...DEFAULT_TRADE_OPTIONS, ...settings.value?.trade }));
const set = (change: Partial<Trade>) => save({ trade: change });

const BASES = [
  { is: false, text: say("Any item of the same kind (any body armour, any ring…): more results, a better idea of the price") },
  { is: true, text: say("Only the same base (Adorned Coat…)") },
];
const VALUES = [{ is: true, text: say("At least the item's exact value") }, { is: false, text: say("Close to it: from a share of the item's value") }];
const START: { is: Trade["startTicks"]; text: string }[] = [
  { is: "settings", text: say("Automatic: defences, DPS, life, resistances, movement speed and the good tiers below") },
  { is: "all", text: say("All of them") }, { is: "none", text: say("None of them") },
];
const UNIQUES: { is: Trade["uniqueTicks"]; text: string }[] = [
  { is: "rolled", text: say("Automatic: the rolled values when there are 3 or fewer, otherwise its name only") },
  { is: "all", text: say("All of them") }, { is: "none", text: say("None: searched by its name only") },
];
const RARITIES: { is: Trade["rarityFilter"]; text: string }[] = [
  { is: "none", text: say("No rarity filter: magic and rare items alike") }, { is: "item", text: say("The item's own rarity (a magic item: magic items only)") },
];
const TIERS = Array.from({ length: 10 }, (_, place) => place + 1);
const MOST_TIERS = 20;

const isExact = computed(() => trade.value.minPercent >= 100);
/** While it is dragged; after that, the one to go back to from the exact value. */
const share = ref<number>();
const shown = computed(() => share.value ?? (isExact.value ? DEFAULT_TRADE_OPTIONS.minPercent : trade.value.minPercent));
function setExact(exact: boolean) {
  share.value = shown.value;
  set({ minPercent: exact ? 100 : share.value });
}
/** Whichever the user moves past the other. */
const setTiers = (...ends: [number, number]) => set({ tickTierMin: Math.min(...ends), tickTier: Math.max(...ends) });
const setBest = (event: Event) => set({ bestTiers: Math.min(MOST_TIERS, Math.max(0, Math.round(numberIn(event) ?? 0))) });
</script>

<template>
  <section v-if="settings" class="form">
    <h2>{{ t("Price check") }}</h2>
    <p>{{ t("Price check: press Alt + F on an item in game (or click the magnifier at the top of the overlay) and tick, in the overlay, what to search; then open it on the trade site. Alt + T opens the search straight in your browser. Both search in the league chosen at the top of the options.") }}</p>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>

    <OneOf :title="t('Items searched')" :answers="BASES" :chosen="trade.sameBase" @choose="(sameBase) => set({ sameBase })" />
    <OneOf :title="t('Modifier values searched')" :answers="VALUES" :chosen="isExact" @choose="setExact">
      <label v-if="!isExact" class="slide">
        <span>{{ t("From") }}</span>
        <input type="range" class="share" min="50" max="99" :value="shown" @input="share = numberIn($event)" @change="set({ minPercent: shown })" />
        <span>{{ t("{percent}% of it", { percent: shown }) }}</span>
      </label>
      <p>{{ t("For example, +100 to maximum Life is searched from {value}. Small values (under 10) are always searched as they are.", { value: isExact ? 100 : shown }) }}</p>
    </OneOf>

    <div>
      <label class="line">{{ t("Listings") }}<select class="sale" :value="trade.saleType" @change="set({ saleType: textIn($event) as SaleType })"><option v-for="{ id, label } in SALE_TYPES" :key="id" :value="id">{{ t(label) }}</option></select></label>
      <p>{{ t("As on the trade site. Instant Buyout: items you can buy right away, without whispering the seller.") }}</p>
    </div>
    <div>
      <label class="line">{{ t("Prices shown in the overlay") }}<select class="listings" :value="trade.listings" @change="set({ listings: Number(textIn($event)) })"><option :value="10">{{ t("The 10 cheapest") }}</option><option :value="20">{{ t("The 20 cheapest (recommended)") }}</option></select></label>
      <p>{{ t("Each price check is one search on the trade site, plus one request per 10 prices. The site limits how many it accepts: Garimpo keeps within its limits and says when to wait. For more, open the search on the trade site.") }}</p>
    </div>

    <OneOf :title="t('Rows ticked at first')" :answers="START" :chosen="trade.startTicks" @choose="(startTicks) => set({ startTicks })">
      <p>{{ t("All or None ignores the tiers and uniques settings below. The base tab still searches the base alone.") }}</p>
    </OneOf>
    <OneOf :title="t('A unique\'s lines ticked at first')" :answers="UNIQUES" :chosen="trade.uniqueTicks" @choose="(uniqueTicks) => set({ uniqueTicks })" />
    <OneOf :title="t('Rarity searched at first (it can be changed in the price check)')" :answers="RARITIES" :chosen="trade.rarityFilter" @choose="(rarityFilter) => set({ rarityFilter })" />
    <fieldset>
      <legend>{{ t("Other modifiers ticked at first") }}</legend>
      <div class="line">
        {{ t("Tier") }} {{ t("from") }}
        <select class="best-tier" :value="trade.tickTierMin" @change="setTiers(Number(textIn($event)), trade.tickTier)"><option v-for="tier in TIERS" :key="tier" :value="tier">T{{ tier }}</option></select>
        {{ t("to") }}
        <select class="worst-tier" :value="trade.tickTier" @change="setTiers(trade.tickTierMin, Number(textIn($event)))"><option v-for="tier in TIERS" :key="tier" :value="tier">T{{ tier }}</option></select>
      </div>
      <label class="line">{{ t("Otherwise, how many of the item's best tiers (0: none)") }}<input type="number" class="best" min="0" :max="MOST_TIERS" :value="trade.bestTiers" @change="setBest" /></label>
      <p>{{ t("Only when nothing else is ticked. For example with 2 best tiers, an item with T4, T3 and T9 modifiers gets its T3 and T4 ones ticked.") }}</p>
    </fieldset>

    <TradeLoginSettings />
  </section>
</template>
