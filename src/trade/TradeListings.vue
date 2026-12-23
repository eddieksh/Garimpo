<script setup lang="ts">
// The listings of a trade site search: price, age, seller, the listed item on request, and the
// site's Travel to Hideout for the user's login. The price check and Advanced Trading show the same.
import { computed, nextTick, ref } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import AppIcon from "../ui/AppIcon.vue";
import { t } from "../i18n/i18n";
import { hasScores, listingLinePoints, listingScore, verdict } from "../item/gear-score";
import type { ItemRules } from "../item/tier-rules";
import { age, currencyIcon, currencyName, errorText } from "./listing";
import type { ListingItem } from "./listing-item";
import { sellerQuery, type Listing } from "./trade-listing";
import { tradeUrl } from "./trade-query";

const props = defineProps<{
  /** `times`: that many of the same seller, at that price. */
  listings: (Listing & { times?: number })[];
  /** Column titles (the price check). */
  titled?: boolean;
  /** Each item's level in the table. */
  showLevel?: boolean;
  league: string;
  /** The search as it is now, to open one seller's listings on the trade site. */
  query: () => object;
  /** Item check rules with points: each listing gets its gear score. */
  rules?: ItemRules;
  itemClass?: string;
  /** Verdicts the listings are coloured by (undefined: not coloured). */
  scoreLevels?: { min: number | null; max?: number | null; label: string; color?: string; listing?: string }[];
}>();
const emit = defineEmits<{ layout: []; error: [text: string] }>();

/** A listing's gear score (undefined: no points apply, or the score is off). */
const scoreOf = (l: { item?: ListingItem }) => (props.rules && l.item ? listingScore(l.item.sections, props.itemClass ?? "", props.rules) : undefined);
/** Each line's points of a listing (for the opened item). */
const linePoints = (l: { item?: ListingItem }) => (props.rules && l.item ? listingLinePoints(l.item.sections, props.itemClass ?? "", props.rules) : []);
const showScores = computed(() => !!props.rules && hasScores(props.rules));
/** A listing's verdict (its colour; the worst one dimmed, the best one highlighted). */
const verdictOf = (l: { item?: ListingItem }) => {
  const s = scoreOf(l);
  return s === undefined || !props.scoreLevels ? undefined : verdict(s, props.scoreLevels);
};
function scoreClass(l: { item?: ListingItem }) {
  const v = verdictOf(l);
  return v ? { high: v.listing === "highlight", dim: v.listing === "dim" } : {};
}
/** The verdict's colour on the score badge and the row. */
function scoreStyle(l: { item?: ListingItem }) {
  const v = verdictOf(l);
  return v ? { "--verdict": v.color } : {};
}

/** The user saved their trade-site login: Instant Buyout prices get a Travel to Hideout button. */
const loggedIn = ref(false);
invoke<boolean>("trade_login_status").then((v) => (loggedIn.value = v), () => {});
const travelled = ref<Record<string, string>>({});
/** The listings whose item is shown under their row. */
const opened = ref<Record<string, boolean>>({});
function toggleItem(l: Listing) {
  opened.value[l.id] = !opened.value[l.id];
  nextTick(() => emit("layout"));
}

/** Travel to the seller's hideout, as the trade site's button (one click, one request). */
async function travel(l: Listing) {
  if (!loggedIn.value || !l.hideoutToken) {
    emit("error", loggedIn.value ? "This listing has no travel ticket. Open it on the official trade site." : t("To travel to hideouts from here, add your pathofexile2.com login in Options → Price check."));
    nextTick(() => emit("layout"));
    return;
  }
  travelled.value[l.id] = "…";
  try {
    await invoke("trade_travel", { token: l.hideoutToken });
    travelled.value[l.id] = t("Travelling…");
    // On the way: the overlay steps aside.
    await invoke("hide_overlay");
  } catch (e) {
    travelled.value[l.id] = "";
    emit("error", errorText(e));
  }
}

/**
 * One listing on the trade site: the trade site can't open a single listing, so the search is
 * opened limited to its seller (their item first, with its Travel to Hideout or whisper button).
 */
const openListing = (l: Listing) => openUrl(tradeUrl(sellerQuery(props.query(), l.account), props.league));
</script>

<template>
  <table class="listings">
    <thead v-if="titled">
      <tr>
        <th v-if="showScores"></th>
        <th colspan="2" class="price">{{ t("Price") }}</th>
        <th v-if="showLevel">{{ t("Level") }}</th>
        <th>{{ t("Listed") }}</th>
        <th>{{ t("Seller") }}</th>
        <th></th>
      </tr>
    </thead>
    <template v-for="l in listings" :key="l.id">
    <tr :class="{ open: opened[l.id], ...scoreClass(l) }" :style="scoreStyle(l)">
      <td v-if="showScores" class="score" :title="verdictOf(l) ? `${t(verdictOf(l)!.label)} · ${t('Gear score of this listing, by your item check points')}` : t('Gear score of this listing, by your item check points')">{{ scoreOf(l) ?? "–" }}</td>
      <td class="amount">{{ l.amount ?? "–" }}</td>
      <td class="currency">
        <template v-if="l.amount === undefined">{{ t("No price") }}</template>
          <template v-else><img v-if="currencyIcon(l.currency)" :src="currencyIcon(l.currency)" alt="" />{{ currencyName(l.currency) }}</template>
      </td>
      <td v-if="showLevel" class="age">{{ l.ilvl ? (titled ? l.ilvl : t("ilvl {n}", { n: l.ilvl })) : "" }}</td>
      <td class="age">{{ age(l.indexed) }}</td>
      <td class="seller" :title="l.seller">
        <span v-if="l.instant" class="instant" :title="t('Instant Buyout')">⚡</span>{{ l.seller }}
        <span v-if="(l.times ?? 1) > 1" class="times" :title="t('Listed {n} times by this seller at this price', { n: l.times! })">×{{ l.times }}</span>
      </td>
      <td class="go">
        <button
          v-if="l.item"
          class="see"
          :class="{ on: opened[l.id] }"
          :title="t(opened[l.id] ? 'Hide the item' : 'Show the item')"
          @click="toggleItem(l)"
        >
          <AppIcon name="eye" style="width:13px;height:13px" />
        </button>
        <span v-if="travelled[l.id]" class="travelled">{{ travelled[l.id] }}</span>
        <button
          v-else-if="l.instant"
          class="hideout"
          :class="{ off: !loggedIn || !l.hideoutToken }"
          :title="t(loggedIn ? 'Travel to the seller\'s hideout (with your trade-site login)' : 'Travel to the seller\'s hideout: needs your pathofexile2.com login (Options → Price check)')"
          @click="travel(l)"
        >
          <AppIcon name="house" style="width:13px;height:13px" />
        </button>
        <button
          :title="t('Open on the trade site, to see the item or travel to the seller\'s hideout')"
          @click="openListing(l)"
        >
          <AppIcon name="external-link" />
        </button>
      </td>
    </tr>
    <tr v-if="opened[l.id] && l.item" class="item">
      <td :colspan="5 + (showScores ? 1 : 0) + (showLevel ? 1 : 0)">
        <div class="listed">
          <p class="title">
            <span v-if="l.item.name">{{ l.item.name }} · </span>{{ l.item.base }}
            <span v-if="l.item.ilvl" class="ilvl">{{ t("ilvl {n}", { n: l.item.ilvl }) }}</span>
          </p>
          <p v-if="l.note" class="prop">{{ t("Seller's note: {note}", { note: l.note }) }}</p>
          <p v-for="(p, i) in l.item.properties" :key="'p' + i" class="prop">{{ p }}</p>
          <p v-if="scoreOf(l) !== undefined" class="listed-score" :style="scoreStyle(l)">
            {{ t("Gear score") }} {{ scoreOf(l) }}<template v-if="verdictOf(l)"> · {{ t(verdictOf(l)!.label) }}</template>
          </p>
          <div v-for="(s, si) in l.item.sections" :key="s.kind" class="mods" :class="s.kind">
            <p v-for="(m, i) in s.lines" :key="i">
              <span v-if="m.tier" class="tier">{{ m.tier }}</span>{{ m.text }}
              <span v-if="linePoints(l)[si]?.[i] != null" class="pts">+{{ linePoints(l)[si][i] }}</span>
            </p>
          </div>
          <p v-if="l.item.corrupted" class="corrupted">{{ t("Corrupted") }}</p>
        </div>
      </td>
    </tr>
    </template>
  </table>
</template>

<style scoped>
.listings { width: 100%; border-collapse: collapse; font-size: 0.85em; }
td { padding: 0.12rem 0.25rem; border-bottom: 1px solid #1b2c30; color: #c0cdca; }
th { padding: 0.1rem 0.25rem; color: #84989a; font-weight: 600; font-size: 0.9em; text-align: left; border-bottom: 1px solid #2b3d42; }
th.price { padding-left: 1.4rem; }
.amount { text-align: right; color: #eaf0ea; font-weight: 600; width: 3.5rem; }
.currency { white-space: nowrap; }
.currency img { width: 1.4em; height: 1.4em; vertical-align: middle; margin-right: 0.25rem; }
.age { color: #84989a; white-space: nowrap; }
.seller { max-width: 9rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #9db0b0; }
.times { color: #f2b84b; }
.instant { margin-right: 0.2rem; }
.go { width: 5rem; text-align: right; white-space: nowrap; }
.go button { vertical-align: middle; line-height: 1; }
.go .see { color: #9db0b0; padding: 0.1rem 0.3rem; }
.go .see.on { color: #ffcf70; border-color: #6b5a2e; }
tr.open td { border-bottom-color: transparent; }
tr.item td { padding: 0 0.25rem 0.35rem; }
.listed { background: #0e1a1d; border: 1px solid #2b3d42; border-radius: 3px; padding: 0.3rem 0.45rem; }
.listed p { margin: 0; line-height: 1.35; }
.listed .title { color: #ffcf70; font-weight: 600; }
.listed .ilvl { margin-left: 0.4rem; color: #84989a; font-weight: 400; font-size: 0.9em; }
.listed .prop { color: #9db0b0; font-size: 0.95em; }
.listed .mods { margin-top: 0.2rem; padding-top: 0.2rem; border-top: 1px solid #203236; color: var(--current-mods, #8888ff); }
.listed .mods.implicit, .listed .mods.enchant, .listed .mods.rune { color: #b9b4ff; }
.listed .mods.fractured { color: #c8a36a; }
.listed .mods.desecrated { color: #c58ad8; }
.listed .tier { margin-right: 0.35rem; font-size: 0.8em; color: #84989a; border: 1px solid #2b3d42; border-radius: 3px; padding: 0 0.2rem; }
.listed .corrupted { margin-top: 0.2rem; color: #e05a4f; }
.go button + button { margin-left: 0.2rem; }
.go .hideout { color: #ffcf70; vertical-align: middle; line-height: 1; padding: 0.1rem 0.3rem; }
.go .hideout.off { opacity: 0.45; }
.travelled { color: #6fd08c; font-size: 0.85em; }
.go button { background: #17262a; color: #6fd08c; border: 1px solid #2b3d42; border-radius: 3px; cursor: pointer; font: inherit; padding: 0 0.35rem; }
td.score {
  --c: var(--verdict, #8fc8e8);
  color: var(--c); font-size: 0.85em; font-weight: 700; text-align: center; padding: 0 0.3em;
  border: 1px solid var(--c); border-radius: 3px; background: color-mix(in srgb, var(--c) 15%, transparent);
}
tr.high { background: color-mix(in srgb, var(--verdict) 10%, transparent); }
tr.dim { opacity: 0.45; }
.listed-score { margin: 0.1rem 0 0.2rem; color: var(--verdict, #8fc8e8); font-weight: 600; }
.listed .pts { color: #8fc8e8; font-size: 0.85em; margin-left: 0.4em; }
</style>
