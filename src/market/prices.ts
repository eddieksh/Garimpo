// The league's prices, the same for every window. They are asked for once an hour at most, and kept between launches.

import { invoke } from "@tauri-apps/api/core";
import { reactive } from "vue";
import type { Settings } from "../options/settings";
import { writeNumber } from "../i18n/i18n";
import { debugLog } from "../shell/debug";
import { isPrice, isWhole, LISTS, PRICE_UNITS, snapshotOf, type Overview, type Snapshot } from "./poe-ninja";

export { PRICE_UNITS, type PriceUnit, type Trend } from "./poe-ninja";

export interface PriceLeague {
  name: string;
  displayName: string;
  hardcore: boolean;
  /** poe.ninja follows it now. */
  indexed: boolean;
  /** What it is called in the addresses of the pages. */
  url?: string;
}

const say = (text: string) => text;
const HOUR = 3_600_000;
const KEPT = "garimpo.prices";
function kept(): Snapshot | null {
  try {
    return JSON.parse(localStorage.getItem(KEPT) ?? "null");
  } catch {
    return null;
  }
}

/** `error`: to show with t(). */
export const prices = reactive<{ snapshot: Snapshot | null; leagues: PriceLeague[]; error: string }>({ snapshot: kept(), leagues: [], error: "" });
// Another window got them.
window.addEventListener("storage", ({ key }) => {
  if (key === KEPT) prices.snapshot = kept();
});

// ---- The league

export async function loadLeagues(): Promise<PriceLeague[]> {
  if (!prices.leagues.length) {
    const all = await invoke<PriceLeague[]>("price_leagues");
    // Nobody can play those of the Early Access any more.
    prices.leagues = all.filter(({ name }) => !name.toLowerCase().includes("early access"));
  }
  return prices.leagues;
}
/** The softcore one that poe.ninja follows. "": it can't be told. */
export function currentLeague(leagues: PriceLeague[]): string {
  const softcore = leagues.filter(({ hardcore }) => !hardcore);
  return (softcore.find(({ indexed }) => indexed) ?? softcore[0])?.name ?? "";
}
/** `chosen` in the options: "" for the current one. */
export async function resolveLeague(chosen: string): Promise<string> {
  const league = chosen || currentLeague(await loadLeagues());
  if (!league) throw new Error(say("poe.ninja lists no current league"));
  return league;
}

// ---- Its prices

/** The one being answered. A new one for another league takes its place, and what the older one brings is dropped. */
let request: { chosen: string; done: Promise<void> } | undefined;
/** `force`: even if they are less than an hour old. */
export function refreshPrices(settings: Settings["prices"] | undefined, force = false): Promise<void> {
  if (!settings?.enabled) return Promise.resolve();
  const chosen = settings.league ?? "";
  if (request?.chosen === chosen) return request.done;
  const mine = { chosen, done: Promise.resolve() };
  request = mine;
  const isMine = () => request === mine;
  mine.done = getPrices(chosen, force, isMine).catch((failure) => {
    if (!isMine()) return;
    prices.error = failure instanceof Error ? failure.message : String(failure);
    debugLog(`prices: ${prices.error}`);
  }).finally(() => {
    if (isMine()) request = undefined;
  });
  return mine.done;
}

async function getPrices(chosen: string, force: boolean, isWanted: () => boolean): Promise<void> {
  const others = kept();
  if (others && others.fetchedAt > (prices.snapshot?.fetchedAt ?? 0)) prices.snapshot = others;
  const league = await resolveLeague(chosen);
  if (!isWanted()) return;
  const now = prices.snapshot;
  if (now && now.league !== league) {
    // Those of another league would be wrong: better none until these come.
    prices.snapshot = null;
    localStorage.removeItem(KEPT);
  } else if (now && !force && isWhole(now) && Date.now() - now.fetchedAt < HOUR) return;

  const missing: string[] = [];
  const overviews = await Promise.all(LISTS.map((category) => invoke<Overview>("price_overview", { league, category }).catch((failure): Overview => {
    debugLog(`prices: ${category} of ${league}: ${failure}`);
    missing.push(category);
    return {};
  })));
  // The ones there are, older but whole, are better than some of the new ones.
  if (missing.length) throw new Error(`Incomplete prices for ${league}: ${missing.sort().join(", ")}`);
  const url = (await loadLeagues().catch(() => [])).find(({ name }) => name === league)?.url;
  const snapshot = snapshotOf(league, overviews, Date.now(), url);
  const count = Object.keys(snapshot.values).length;
  if (!count) throw new Error(say("poe.ninja has no prices for this league"));
  if (!isWanted()) return;
  prices.snapshot = snapshot;
  prices.error = "";
  localStorage.setItem(KEPT, JSON.stringify(snapshot));
  debugLog(`prices: ${count} of ${league}`);
}

// ---- In words

/** The thing's page on poe.ninja. */
export function ninjaUrl(name: string): string | undefined {
  const { leagueUrl, pages } = prices.snapshot ?? {};
  return leagueUrl && pages?.[name] && `https://poe.ninja/poe2/economy/${leagueUrl}/${pages[name]}`;
}

/** With three digits or so, as the user writes them: "0.17", "3.25", "21.5", "720". */
export function formatPrice(value: number): string {
  if (value >= 100) return writeNumber(Math.round(value));
  return writeNumber(Number(value >= 10 ? value.toFixed(1) : value >= 1 ? value.toFixed(2) : value.toPrecision(2)));
}
/** In each of the units chosen. */
const inUnits = (value: number, chosen: string[]) => PRICE_UNITS.flatMap(({ id, short }) => {
  const rate = prices.snapshot?.units[id];
  return chosen.includes(id) && isPrice(rate) && isPrice(value) ? [`${formatPrice(value / rate)} ${short}`] : [];
});
/** "0.17 ex · 0.03 div": of so many of a thing, by its English name. "": it has no price. */
export const priceLabel = (name: string, units: string[], count = 1): string => inUnits((prices.snapshot?.values[name] ?? NaN) * count, units).join(" · ");
/** "722 ex": an amount of the league's prices, in the first unit chosen. */
export const valueLabel = (value: number, units: string[]): string => inUnits(value, units)[0] ?? "";
