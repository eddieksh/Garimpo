// What the trade site answers the price check with, and what those offers say the item is worth.

import { computed, onUnmounted, ref, shallowRef } from "vue";
import { t } from "../i18n/i18n";
import { LEAGUE_UNKNOWN } from "../market/league";
import { divineInExalted } from "../market/price-text";
import { prices } from "../market/prices";
import { latestOnly } from "../shell/latest";
import { errorText } from "./listing";
import { fetchBoundedBatches, hasListingPrice, isOwnAccount } from "./offers";
import { bySeller, looksPriceFixed, priceNote, priceRange } from "./price-check";
import type { PriceQuestion } from "./price-question";
import { accountOf, fetchTen, hasMore, searchSite, type Found } from "./site-search";
import { UNKNOWN_BASE } from "./trade-rows";

const say = (text: string) => text;
/** Under so many, one seller's mood is the price. */
const FEW_FOUND = 5;

export function usePriceAnswer(props: Readonly<{ league: string }>, question: PriceQuestion) {
  const { options, found, asked } = question;
  const answer = shallowRef<Found & { currency: string }>();
  const loading = ref(false);
  const error = ref("");
  const ask = latestOnly();

  /** What the search can't be made without. It says so. */
  function refuses(): boolean {
    const missing = !found.value.searchable ? UNKNOWN_BASE : !props.league ? LEAGUE_UNKNOWN : "";
    if (missing) error.value = t(missing);
    return missing !== "";
  }

  const wanted = computed(() => (options.value.listings === 20 ? 20 : 10));
  /** One line for each seller: twenty of the same are one offer. */
  const offers = computed(() => bySeller(answer.value?.listings ?? []).slice(0, wanted.value));
  async function search() {
    if (refuses()) return;
    const { currency } = asked;
    const says = (offer: Record<string, any>) => hasListingPrice(offer) && !isOwnAccount(accountOf(offer), options.value.account);
    await ask(() => searchSite(props.league, question.query()), async (now) => {
      answer.value = Object.assign(now, { currency });
      await fetchBoundedBatches(() => answer.value === now && hasMore(now) && offers.value.length < wanted.value, () => fetchTen(now, says));
    }, { loading: (value) => { loading.value = value; }, error: (value) => { error.value = value ? errorText(value) : ""; } });
  }
  function forget() {
    ask.forget();
    loading.value = false;
    error.value = "";
    answer.value = undefined;
  }
  onUnmounted(forget);

  /** A price is of what was asked: with the question changed, there is none. */
  const current = computed(() => (answer.value?.query === JSON.stringify(question.query()) ? answer.value : undefined));
  const few = computed(() => !!current.value && current.value.total < FEW_FOUND && question.canAskLess.value);
  /** Offers nobody means to sell at. Not where the user chose the currency. */
  const bait = computed(() => !!current.value && !current.value.currency && looksPriceFixed(offers.value));
  const range = computed(() => (current.value && !bait.value ? priceRange(offers.value, prices.snapshot?.units ?? {}) : undefined));
  /** What to write on it to sell it. */
  const notes = computed(() => {
    if (!range.value) return [];
    const fast = { label: say("Sell fast"), note: priceNote(range.value.low, divineInExalted()) };
    const typical = { label: say("Typical price"), note: priceNote(range.value.typical, divineInExalted()) };
    return [fast, typical].filter((one, place): one is { label: string; note: string } => !!one.note && (place === 0 || one.note !== fast.note));
  });

  return { answer: current, offers, loading, error, few, bait, range, notes, refuses, search, forget };
}
export type PriceAnswer = ReturnType<typeof usePriceAnswer>;
