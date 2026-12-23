<script setup lang="ts">
// What a search of the trade site found: a row for each offer, with its item on request.
import { openUrl } from "@tauri-apps/plugin-opener";
import { computed, nextTick, ref } from "vue";
import { t } from "../i18n/i18n";
import { listingLinePoints, listingScore, verdict } from "../item/gear-score";
import type { ItemRules } from "../item/tier-rules";
import AppIcon from "../ui/AppIcon.vue";
import ListedItem from "./ListedItem.vue";
import { age, currencyIcon, currencyName } from "./listing";
import { sellerQuery, type Listing } from "./offers";
import { tradeUrl } from "./trade-query";
import TravelButton from "./TravelButton.vue";
import { useTravel } from "./travel";

const props = defineProps<{
  /** `times`: so many the same, of the same seller. */
  listings: (Listing & { times?: number })[];
  titled?: boolean;
  showLevel?: boolean;
  league: string;
  /** As it is asked now, for the seller's page. */
  query: () => object;
  /** The user's rules: each item gets a score. */
  rules?: ItemRules;
  itemClass?: string;
  /** With these, the score gives its colour to the row. */
  scoreLevels?: Parameters<typeof verdict>[1];
}>();
const emit = defineEmits<{ layout: []; error: [text: string] }>();

const travel = useTravel((text) => { emit("error", text); nextTick(() => emit("layout")); });
const say = (text: string) => text;
const SCORE = say("Gear score of this listing, by your item check points");

const rows = computed(() => props.listings.map((offer) => {
  const sections = offer.item?.sections ?? [];
  const itemClass = props.itemClass ?? "";
  const score = props.rules && offer.item ? listingScore(sections, itemClass, props.rules) : undefined;
  return {
    offer, score,
    said: score !== undefined && props.scoreLevels ? verdict(score, props.scoreLevels) : undefined,
    points: props.rules ? listingLinePoints(sections, itemClass, props.rules) : [],
  };
}));
const columns = computed(() => 5 + Number(!!props.rules) + Number(!!props.showLevel));

const open = ref(new Set<string>());
function look(id: string) {
  if (!open.value.delete(id)) open.value.add(id);
  nextTick(() => emit("layout"));
}
/** The site has a page for a search, and none for an offer: the search, of that seller only. */
const visit = ({ account }: Listing) => openUrl(tradeUrl(sellerQuery(props.query(), account), props.league));
</script>

<template>
  <table class="listings">
    <thead v-if="titled">
      <tr>
        <th v-if="rules" />
        <th scope="col" class="amount">{{ t("Price") }}</th><th />
        <th v-if="showLevel" scope="col">{{ t("Level") }}</th>
        <th scope="col">{{ t("Listed") }}</th>
        <th scope="col">{{ t("Seller") }}</th>
        <th />
      </tr>
    </thead>
    <template v-for="{ offer, score, said, points } in rows" :key="offer.id">
      <tr :class="said?.listing" :style="{ '--verdict': said?.color }">
        <td v-if="rules" :title="said ? `${t(said.label)} · ${t(SCORE)}` : t(SCORE)"><b class="score">{{ score ?? "–" }}</b></td>
        <td class="amount">{{ offer.amount ?? "–" }}</td>
        <td v-if="offer.amount === undefined">{{ t("No price") }}</td>
        <td v-else class="currency"><img v-if="currencyIcon(offer.currency)" :src="currencyIcon(offer.currency)" alt="" /> {{ currencyName(offer.currency) }}</td>
        <td v-if="showLevel" class="dim">{{ offer.ilvl && !titled ? t("ilvl {n}", { n: offer.ilvl }) : offer.ilvl }}</td>
        <td class="dim">{{ age(offer.indexed) }}</td>
        <td class="seller" :title="offer.seller">
          <span v-if="offer.instant" :title="t('Instant Buyout')">⚡</span> {{ offer.seller }}
          <b v-if="(offer.times ?? 1) > 1" class="times" :title="t('Listed {n} times by this seller at this price', { n: offer.times! })">×{{ offer.times }}</b>
        </td>
        <td>
          <span class="go">
            <button v-if="offer.item" type="button" class="see" :aria-expanded="open.has(offer.id)" :title="open.has(offer.id) ? t('Hide the item') : t('Show the item')" @click="look(offer.id)"><AppIcon name="eye" /></button>
            <TravelButton v-if="offer.instant || travel.said[offer.id]" :travel="travel" :offer="offer" />
            <button type="button" :title="t('Open on the trade site, to see the item or travel to the seller\'s hideout')" @click="visit(offer)"><AppIcon name="external-link" /></button>
          </span>
        </td>
      </tr>
      <tr v-if="offer.item && open.has(offer.id)"><td :colspan="columns"><ListedItem :item="offer.item" :note="offer.note" :score="score" :verdict="said" :points="points" /></td></tr>
    </template>
  </table>
</template>

<style scoped>
table { width: 100%; border-collapse: collapse; font-size: 0.85em; }
th { border-bottom: 1px solid #2b3d42; color: #84989a; font-size: 0.9em; font-weight: 600; text-align: left; }
th, td { padding: 0.15rem 0.3rem; }
td { border-bottom: 1px solid #1b2c30; color: #c0cdca; }
.amount { width: 3.2rem; text-align: right; }
td.amount { color: #eaf0ea; font-weight: 600; }
.currency, .dim { white-space: nowrap; }
.dim { color: #84989a; }
img { width: 1.4em; height: 1.4em; vertical-align: middle; }
.seller { max-width: 9rem; overflow: hidden; color: #9db0b0; text-overflow: ellipsis; white-space: nowrap; }
.times { color: #f2b84b; }

.go { display: flex; justify-content: flex-end; align-items: center; gap: 0.2rem; }
.go > button { display: inline-flex; padding: 0.15rem 0.3rem; border: 1px solid #2b3d42; border-radius: 3px; background: #17262a; color: #6fd08c; cursor: pointer; }
.go > button:hover { border-color: #f2b84b; }
.go > .see { color: #9db0b0; }
.go > .see[aria-expanded="true"] { border-color: #6b5a2e; color: #ffcf70; }
.go :deep(svg) { width: 13px; height: 13px; }

.score {
  --colour: var(--verdict, #8fc8e8);
  display: block; border: 1px solid var(--colour); border-radius: 3px; background: color-mix(in srgb, var(--colour) 15%, transparent);
  color: var(--colour); font-size: 0.9em; text-align: center;
}
.highlight { background: color-mix(in srgb, var(--verdict) 10%, transparent); }
.dim:is(tr) { opacity: 0.45; }
</style>
