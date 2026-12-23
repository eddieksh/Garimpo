// One thing asked of the trade site at a time by the full search form, and how it goes.

import { onUnmounted, ref } from "vue";
import { t } from "../i18n/i18n";
import { LEAGUE_UNKNOWN } from "../market/league";
import { latestOnly } from "../shell/latest";
import { errorText } from "./listing";

const say = (text: string) => text;
const TOO_HEAVY = say("The trade site finds this search too heavy to answer without a login. Use fewer modifiers here, or press Trade site: it opens the same search there, where your login raises the limit.");
const inWords = (error: unknown) => (/too complex/i.test(String(error)) ? t(TOO_HEAVY) : errorText(error));

export function useTradeRequest() {
  const loading = ref(false);
  const error = ref("");
  const ask = latestOnly();
  const state = {
    loading: (value: boolean) => { loading.value = value; },
    error: (value: unknown) => { error.value = value ? inWords(value) : ""; },
  };
  function forget() {
    ask.forget();
    state.loading(false);
    state.error("");
  }
  onUnmounted(forget);
  return {
    loading, error, forget,
    send: <T>(request: () => Promise<T>, show: (answer: T) => Promise<void>) => ask(request, show, state),
    /** Says so, and is true, where there is no league to search in. */
    lacks(league: string): boolean {
      if (!league) error.value = t(LEAGUE_UNKNOWN);
      return !league;
    },
  };
}
export type TradeRequest = ReturnType<typeof useTradeRequest>;
