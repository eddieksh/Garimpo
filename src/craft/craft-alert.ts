// Tells over the game, once, that a recipe began to look good: so nobody has to keep watching the list. The prices are
// averages, and the alert says so: the game's exchange has the last word.
import { invoke } from "@tauri-apps/api/core";
import { watch } from "vue";
import { language, t } from "../i18n/i18n";
import { formatPrice, refreshPrices } from "../market/prices";
import { percent } from "../market/rows";
import type { Settings } from "../options/settings";
import { debugLog } from "../shell/debug";
import { checkIdeas, ideasNow } from "./ideas-now";
import { SPREAD, type CheckedIdea } from "./pairs";
import { pricesOf } from "./shown-prices";
import { SHORT } from "./told";

/** The prices are asked for again only once they are old: most looks ask for nothing. */
const LOOK_EVERY = 60_000;
/** At once. More would be a list, and there is a page for that. */
const MOST = 3;

const isGood = ({ verdict }: CheckedIdea) => verdict === "check" || verdict === "pays";
/**
 * `told`: the results already told. One is told again only after its profit was gone: a price that hovers isn't news,
 * nor is a recipe whose prices didn't come this time.
 */
export function craftNews(ideas: CheckedIdea[], told: ReadonlySet<string>): { told: Set<string>; news: CheckedIdea[] } {
  const next = new Set(told);
  const news: CheckedIdea[] = [];
  for (const idea of ideas) {
    if (!isGood(idea)) {
      if (idea.margin < SPREAD) next.delete(idea.to);
      continue;
    }
    // Who read its price in the game knows already.
    if (!next.has(idea.to) && !idea.real) news.push(idea);
    next.add(idea.to);
  }
  return { told: next, news: news.slice(0, MOST) };
}

function alertOf(idea: CheckedIdea, at: Date) {
  const { unit, buy, sell } = pricesOf(idea);
  const parts = idea.parts.map(({ name, count }) => (count > 1 ? `${count} × ${name}` : name)).join(" + ");
  return {
    id: `craft/${idea.to}/${at.getTime()}`, token: "", alert: true, title: `→ ${idea.to}`,
    detail: `${parts} · ${t("averages of {time}: check in the exchange", { time: at.toLocaleTimeString(language.value, { hour: "2-digit", minute: "2-digit" }) })}`,
    price: t("Buy at {buy}, sell at {sell}", { buy: buy.map((price) => formatPrice(price)).join(" + "), sell: `${formatPrice(sell)} ${SHORT[unit]}` }),
    market: "", off: percent(idea.margin),
  };
}

/** Follows the settings until the function returned is called. */
export function startCraftAlerts(settings: () => Settings | null): () => void {
  let told = new Set<string>();
  let looking = false;
  async function look() {
    const now = settings();
    if (!now?.craftAlert) return void told.clear();
    if (looking) return;
    looking = true;
    try {
      // Nobody is there to be told, and poe.ninja isn't asked for nothing.
      if (!(await invoke<boolean>("game_open"))) return;
      await refreshPrices({ ...now.prices, enabled: true });
      await checkIdeas();
      if (!settings()?.craftAlert) return;
      const found = craftNews(ideasNow.value, told);
      told = found.told;
      for (const idea of found.news) await invoke("hunter_alert", { offer: alertOf(idea, new Date()) });
    } catch (error) {
      debugLog(`craft alerts: ${error}`);
    } finally {
      looking = false;
    }
  }
  const stopWatching = watch(() => [settings()?.craftAlert, settings()?.prices.league], () => {
    told.clear();
    void look();
  }, { immediate: true });
  const timer = setInterval(() => void look(), LOOK_EVERY);
  return () => { stopWatching(); clearInterval(timer); };
}
