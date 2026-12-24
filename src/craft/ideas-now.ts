// The craft ideas at the prices of now: first by the average prices Garimpo has, then each one checked in the
// currencies it is traded for, which are asked for only while a page shows them.
import { invoke } from "@tauri-apps/api/core";
import { computed, reactive } from "vue";
import { placeOf } from "../market/poe-ninja";
import { prices } from "../market/prices";
import { craftIdeas } from "./ideas";
import type { Recipe } from "./recipes";
import { check, inOrderOfWorth, readPairs, type Pair, type PairsAnswer } from "./pairs";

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

export const ideasNow = computed(() => inOrderOfWorth(byAverage.value.flatMap((idea) => check(idea, listOf) ?? [])));
export const payingNow = computed(() => ideasNow.value.filter(({ verdict }) => verdict === "pays"));
/** When the oldest price shown was asked for. */
export const checkedAt = computed(() => {
  const times = ideasNow.value.flatMap(namesOf).map((name) => exchange.pairs[name]?.at).filter((at): at is number => !!at);
  return times.length ? Math.min(...times) : undefined;
});

/** Keeps them fresh while a page shows them. Returns what stops it. */
export function keepChecking(): () => void {
  const timer = setInterval(() => void checkIdeas(), FRESH);
  return () => clearInterval(timer);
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
