// The craft ideas at the prices of now: first by the average prices Garimpo has, then each one checked in the
// currencies it is traded for, which are asked for only while a page shows them.
import { invoke } from "@tauri-apps/api/core";
import { computed, reactive, ref, watch } from "vue";
import { placeOf } from "../market/poe-ninja";
import { prices } from "../market/prices";
import { craftIdeas } from "./ideas";
import type { Recipe } from "./recipes";
import { lastSeen, seen } from "./seen-prices";
import { atGamePrices, check, inOrderOfWorth, readPairs, type Pair, type PairsAnswer } from "./pairs";

/** poe.ninja reads the game's exchange about once an hour. */
const FRESH = 10 * 60_000;
/** Asked for at once. */
const TOGETHER = 4;

export const exchange = reactive({ league: "", pairs: {} as Record<string, { at: number; list: Pair[] }>, loading: false, failed: false });

const byAverage = computed(() => {
  const { values = {}, units, trends } = prices.snapshot ?? {};
  const exalted = units?.exalted;
  if (!exalted) return [];
  const inExalted = (amount: number | undefined) => (amount === undefined ? undefined : amount / exalted);
  return craftIdeas(Object.keys(values), { value: (name) => inExalted(values[name]), volume: (name) => inExalted(trends?.[name]?.volume), trend: (name) => trends?.[name] });
});
const namesOf = ({ parts, to }: Recipe) => [...parts.map(({ name }) => name), to];
const listOf = (name: string) => (exchange.league === prices.snapshot?.league ? exchange.pairs[name]?.list ?? [] : []);

/** Moves on, for what was seen in the game to grow old. */
const clock = ref(Date.now());
/** What was seen in the game, in Exalted Orbs. */
function seenOf(name: string, side: "buy" | "sell") {
  const { league, units } = prices.snapshot ?? {};
  const found = lastSeen(league, name, side, clock.value);
  const [unit, exalted] = [found && units?.[found.unit], units?.exalted];
  return found && unit && exalted ? { price: (found.price * unit) / exalted, at: found.at } : undefined;
}
export const ideasNow = computed(() => inOrderOfWorth(byAverage.value.flatMap((idea) => {
  const checked = check(idea, listOf);
  return checked ? atGamePrices(checked, seenOf) : [];
})));
/** What pays, or is worth looking at in the game. */
export const payingNow = computed(() => ideasNow.value.filter(({ verdict }) => verdict === "pays" || verdict === "check"));
/** When the oldest price shown was asked for. */
export const checkedAt = computed(() => {
  const times = ideasNow.value.flatMap(namesOf).map((name) => exchange.pairs[name]?.at).filter((at): at is number => !!at);
  return times.length ? Math.min(...times) : undefined;
});

/** Keeps them fresh while a page shows them, and `isWanted`. Returns what stops it. */
export function keepChecking(isWanted = () => true): () => void {
  const timer = setInterval(() => { if (isWanted()) void checkIdeas(); }, FRESH);
  const ticking = setInterval(() => { clock.value = Date.now(); }, 60_000);
  // What was read a moment ago isn't from the future.
  const stopWatching = watch(seen, () => { clock.value = Date.now(); });
  clock.value = Date.now();
  return () => { [timer, ticking].forEach(clearInterval); stopWatching(); };
}

let running: Promise<void> | undefined;
/** `force`: even those just asked for. */
export function checkIdeas(force = false): Promise<void> {
  return (running ??= ask(force).finally(() => { running = undefined; }));
}
async function ask(force: boolean): Promise<void> {
  const { league, pages } = prices.snapshot ?? {};
  if (!league) return;
  if (exchange.league !== league) Object.assign(exchange, { league, pairs: {} });
  const old = Date.now() - FRESH;
  const names = [...new Set(byAverage.value.flatMap(namesOf))].filter((name) => force || (exchange.pairs[name]?.at ?? 0) < old);
  Object.assign(exchange, { loading: names.length > 0, failed: false });
  const next = async (): Promise<void> => {
    for (let name = names.shift(); name; name = names.shift()) {
      const place = placeOf(pages?.[name]);
      if (!place) continue;
      try {
        const list = readPairs(await invoke<PairsAnswer>("price_pairs", { league, ...place }) ?? {});
        // The user chose another league meanwhile.
        if (exchange.league === league) exchange.pairs[name] = { at: Date.now(), list };
      } catch {
        exchange.failed = true;
      }
    }
  };
  await Promise.all(Array.from({ length: TOGETHER }, next));
  exchange.loading = false;
}
