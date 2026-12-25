// Asks the trade site for the demand's samples while the tracker is on: one step at a time, far apart, so that the
// user's own searches always have room in what the site allows.
import { invoke } from "@tauri-apps/api/core";
import { shallowReactive, watch } from "vue";
import { currentLeague, loadLeagues, prices, refreshPrices } from "../market/prices";
import type { Settings } from "../options/settings";
import { debugLog } from "../shell/debug";
import { errorText } from "../trade/listing";
import { demandSearch, looked, newSample, nextStep, noDemand, outcome, stillGood, type DemandData, type Sample } from "./demand";

const KEY = "garimpo.demand";
/** 25 of the 50 offers' requests, and 10 of the 30 searches, that the site allows in five minutes. */
const STEP_EVERY = 12_000;
const SAMPLE_REST = 30_000;
/** After an error that says nothing of when. */
const REST = 2 * 60_000;

function read(): DemandData {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY)!);
    if (typeof kept?.league === "string" && Array.isArray(kept.samples) && Array.isArray(kept.outcomes)) return kept;
  } catch {
    // Nothing kept, or nothing that can be read.
  }
  return noDemand();
}
/** The data is replaced whole, never changed. */
export const demand = shallowReactive({ data: read(), problem: "" });
function keep(data: DemandData) {
  demand.data = data;
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // No room: until Garimpo closes, then.
  }
}

async function sample(kind: string, league: string) {
  const { id, result } = await invoke<{ id: string; result?: string[] }>("trade_search", { league, query: demandSearch(kind) });
  if (demand.data.league === league) keep({ ...demand.data, samples: [...demand.data.samples, newSample(kind, id, result ?? [], Date.now())] });
}
async function look(one: Sample, ids: string[], league: string) {
  const answers = ids.length ? await invoke<unknown>("trade_fetch", { searchId: one.search, ids }) : [];
  if (!Array.isArray(answers)) throw new Error("no offers in the answer");
  const units: Partial<Record<string, number>> = prices.snapshot?.units ?? {};
  const found = answers.flatMap((answer) => {
    const seen = outcome(one.kind, one.at, answer, (currency) => (units[currency] ?? NaN) / (units.exalted ?? NaN), Date.now());
    return seen ? [[answer.id, seen] as const] : [];
  });
  if (demand.data.league === league) keep(looked(demand.data, one, ids, Object.fromEntries(found), Date.now()));
}

/** Follows the settings until the function returned is called. */
export function startDemand(settings: () => Settings | null): () => void {
  let busy = false;
  let restUntil = 0;
  let lastSample = 0;
  async function step() {
    const now = settings();
    if (!now?.demandTracker || busy || Date.now() < restUntil) return;
    busy = true;
    try {
      if (!now.prices.league && !prices.leagues.length) await loadLeagues();
      const league = now.prices.league || currentLeague(prices.leagues);
      if (!league) return;
      await refreshPrices({ ...now.prices, enabled: true });
      if (demand.data.league !== league) keep(noDemand(league));
      keep(stillGood(demand.data, Date.now()));
      const next = nextStep(demand.data, Date.now());
      // Without what a Divine Orb is worth, no price can be told.
      if (!next || !prices.snapshot?.units.exalted) return;
      if ("look" in next) await look(next.look, next.ids, league);
      else if (Date.now() - lastSample >= SAMPLE_REST) {
        lastSample = Date.now();
        await sample(next.sample, league);
      }
      demand.problem = "";
    } catch (error) {
      const wait = /^wait:(\d+)/.exec(String(error));
      restUntil = Date.now() + (wait ? Number(wait[1]) * 1000 : REST);
      // To wait is how it goes, not a problem.
      demand.problem = wait ? "" : errorText(error);
      debugLog(`demand: ${error}`);
    } finally {
      busy = false;
    }
  }
  const stopWatching = watch(() => settings()?.demandTracker, () => { restUntil = 0; demand.problem = ""; void step(); }, { immediate: true });
  const timer = setInterval(() => void step(), STEP_EVERY);
  return () => { stopWatching(); clearInterval(timer); };
}
