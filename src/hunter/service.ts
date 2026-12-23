// Deal hunter, wired: keeps the live searches of hunter.rs in step with the settings and the
// market's prices, judges each new listing, and hands the deals to the alert over the game.
// Runs in the main window, which stays alive in the tray.
import { reactive, watch as follow } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { debugLog } from "../shell/debug";
import { currencyName } from "../trade/listing";
import { toListing } from "../trade/trade-listing";
import { modData } from "../data/mod-data";
import { formatPrice, prices, refreshPrices } from "../market/prices";
import { saveSettings, type Settings } from "../options/settings";
import { checkAlerts } from "../market/alerts";
import { marketRows, percent, shortPrice } from "../market/rows";
import { refreshUniques, uniques } from "../market/uniques";
import { t } from "../i18n/i18n";
import { currencyValue, judge, limitOf, watchQuery, WATCHES_MAX, type Deal } from "./hunter";

export interface WatchStatus {
  state: "connecting" | "watching" | "paused" | "waiting" | "retrying" | "stopped";
  /** "waiting": the seconds. */
  message: string;
  /** The reason the site gave, as is. */
  detail?: string;
}
export interface FoundDeal extends Deal {
  at: number;
  /** How the travel went, once asked. */
  travel?: "sent" | string;
}
export const hunter = reactive<{ statuses: Record<string, WatchStatus>; deals: FoundDeal[]; error: string }>({ statuses: {}, deals: [], error: "" });
const DEALS_MAX = 50;
/** The prices refresh themselves at most once an hour: asked more often, so that they do. */
const PRICES_EVERY = 10 * 60 * 1000;

/** Currency prices, even when their display is turned off: a deal can't be told without them. */
export function refreshMarket(settings: Settings, force = false) {
  return Promise.all([refreshPrices({ ...settings.prices, enabled: true }, force), refreshUniques(settings.prices, force)]);
}

export const divineInExalted = (): number | undefined => {
  const units = prices.snapshot?.units;
  return units?.divine && units.exalted ? units.divine / units.exalted : undefined;
};
export const priceText = (exalted: number) => shortPrice(exalted, divineInExalted(), formatPrice);

/** What to search now; empty while off or while the prices aren't known. */
export function wanted(settings: Settings | null): { league: string; watches: { id: string; query: object }[] } {
  const snapshot = prices.snapshot;
  if (!settings?.hunter?.enabled || !snapshot) return { league: "", watches: [] };
  const sameLeague = uniques.snapshot?.league === snapshot.league ? uniques.snapshot : null;
  const watches = settings.hunter.watches.filter((w) => w.enabled).flatMap((w) => {
    const limit = limitOf(w, settings.hunter.discount, sameLeague);
    return limit ? [{ id: w.id, query: watchQuery(w, limit) }] : [];
  });
  return { league: snapshot.league, watches: watches.slice(0, WATCHES_MAX) };
}

export async function travel(deal: FoundDeal) {
  try {
    await invoke("trade_travel", { token: deal.token, hunter: true });
    deal.travel = "sent";
  } catch (e) {
    deal.travel = String(e);
  }
}

/** Follows the settings until the function returned is called. */
export function startHunter(settings: () => Settings | null): () => void {
  let sent = "";
  let stopped = false;
  /** One at a time: the same price must not be told twice. */
  let telling: Promise<void> = Promise.resolve();
  const releases: UnlistenFn[] = [];
  const keep = (release: UnlistenFn) => (stopped ? release() : releases.push(release));

  async function sync(again = false) {
    const next = wanted(settings());
    const key = JSON.stringify(next);
    if (key === sent && !again) return;
    sent = key;
    const ids = new Set(next.watches.map((w) => w.id));
    for (const id of Object.keys(hunter.statuses)) if (!ids.has(id)) delete hunter.statuses[id];
    try {
      await invoke("hunter_sync", next);
      hunter.error = "";
    } catch (e) {
      sent = "";
      hunter.error = String(e);
    }
  }

  function onListings(id: string, results: unknown[]) {
    const s = settings();
    const watch = s?.hunter.watches.find((w) => w.id === id && w.enabled);
    if (!s?.hunter.enabled || !watch) return;
    const limit = limitOf(watch, s.hunter.discount, uniques.snapshot);
    if (!limit) return;
    for (const result of results) {
      // A listing already gone comes back empty.
      if (!result) continue;
      const verdict = judge(toListing(result, true), watch, limit, (c) => currencyValue(c, prices.snapshot, modData.exchange ?? {}), s.trade.account);
      if ("skip" in verdict) {
        debugLog(`hunter: ${watch.name}: left alone (${verdict.skip})`);
        continue;
      }
      const { deal } = verdict;
      if (hunter.deals.some((d) => d.id === deal.id)) continue;
      hunter.deals.unshift({ ...deal, at: Date.now() });
      hunter.deals.splice(DEALS_MAX);
      invoke("hunter_alert", {
        offer: {
          id: deal.id, token: deal.token, title: deal.title,
          detail: [deal.base, deal.corrupted && t("corrupted"), deal.shaky && t("few on sale: unsure market price")].filter(Boolean).join(" · "),
          price: `${formatPrice(deal.amount)} ${currencyName(deal.currency)}`,
          market: deal.market ? priceText(deal.market) : "",
          off: deal.off === undefined ? "" : `-${deal.off}%`,
        },
      }).catch((e) => debugLog(`hunter: alert failed: ${e}`));
    }
  }

  /** The followed items whose price was reached: told over the game, once (alerts.ts). */
  async function tellAlerts() {
    const s = settings();
    const snapshot = prices.snapshot;
    // Prices of another league would tell nonsense.
    if (!s?.followed.some((f) => f.alert) || !snapshot || uniques.snapshot?.league !== snapshot.league) return;
    const { followed, due } = checkAlerts(marketRows(snapshot, uniques.snapshot), s.followed);
    if (followed === s.followed) return;
    await saveSettings({ followed });
    for (const { item, row } of due) {
      const alert = item.alert!;
      await invoke("hunter_alert", {
        offer: {
          id: `price/${item.name}/${item.base}/${alert.exalted}/${snapshot.fetchedAt}`, token: "", alert: true, title: item.name,
          detail: t(alert.above ? "Price alert: it went up to {price}" : "Price alert: it went down to {price}", { price: priceText(alert.exalted) }),
          price: priceText(row.exalted), market: "", off: row.change === undefined ? "" : percent(row.change),
        },
      });
    }
  }

  const refresh = () => {
    const s = settings();
    if (s?.hunter?.enabled || s?.followed?.some((f) => f.alert)) refreshMarket(s);
  };
  const unfollow = follow(
    [() => settings()?.hunter, () => settings()?.followed, () => settings()?.prices.league, () => prices.snapshot?.fetchedAt, () => uniques.snapshot?.fetchedAt],
    () => {
      refresh();
      // The alert comes after: turning the searches off empties what is on screen.
      telling = telling.then(() => sync()).then(tellAlerts).catch((e) => debugLog(`price alerts: ${e}`));
    },
    { deep: true, immediate: true },
  );
  const timer = setInterval(refresh, PRICES_EVERY);
  listen<{ id: string } & WatchStatus>("hunter-status", ({ payload: { id, state, message, detail } }) => (hunter.statuses[id] = { state, message, detail })).then(keep, () => {});
  listen<{ id: string; listings: unknown }>("hunter-listings", ({ payload }) => Array.isArray(payload.listings) && onListings(payload.id, payload.listings)).then(keep, () => {});
  listen<{ id: string; error: string | null }>("hunter-travel", ({ payload }) => {
    const deal = hunter.deals.find((d) => d.id === payload.id);
    if (deal) deal.travel = payload.error ?? "sent";
  }).then(keep, () => {});
  // Another login, or none: every search starts again with it.
  listen("trade-login-changed", () => invoke("hunter_sync", { league: "", watches: [] }).then(() => sync(true), () => {})).then(keep, () => {});

  return () => {
    stopped = true;
    unfollow();
    clearInterval(timer);
    releases.forEach((release) => release());
  };
}
