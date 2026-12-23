// Unique items' prices from poe.ninja (what is on sale, not what was traded), fetched by the backend.
// At most once an hour per league; the last ones are kept between launches.
import { reactive } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { debugLog } from "../shell/debug";
import { resolveLeague } from "./prices";
import { readUniques, type Overview, type UniqueSnapshot } from "./unique-prices";
import type { Settings } from "../options/settings";

/** poe.ninja's lists (must match prices.rs), and each one's part of its page addresses. */
const LISTS: Record<string, string> = {
  UniqueWeapons: "unique-weapons", UniqueArmours: "unique-armours", UniqueAccessories: "unique-accessories", UniqueJewels: "unique-jewels",
  UniqueFlasks: "unique-flasks", UniqueCharms: "unique-charms", UniqueTablets: "unique-tablets", UniqueSanctumRelics: "unique-sanctum-relics",
};
const MAX_AGE = 60 * 60 * 1000;
const STORAGE_KEY = "garimpo.uniques";
function load(): UniqueSnapshot | null {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
  } catch {
    return null;
  }
}

export const uniques = reactive<{ snapshot: UniqueSnapshot | null; error: string; loading: boolean }>({ snapshot: load(), error: "", loading: false });

/** Prices another window saved more recently than ours. */
function adoptNewer() {
  const stored = load();
  if (stored && (!uniques.snapshot || stored.fetchedAt > uniques.snapshot.fetchedAt)) uniques.snapshot = stored;
}
window.addEventListener("storage", (e) => {
  if (e.key === STORAGE_KEY) adoptNewer();
});

export async function refreshUniques(settings: Settings["prices"] | undefined, force = false): Promise<void> {
  if (!settings || uniques.loading) return;
  uniques.loading = true;
  try {
    adoptNewer();
    const league = await resolveLeague(settings.league ?? "");
    const s = uniques.snapshot;
    if (s && s.league !== league) uniques.snapshot = null;
    else if (!force && s && Date.now() - s.fetchedAt < MAX_AGE) return;
    const lists = await Promise.all(
      Object.entries(LISTS).map(async ([category, page]) => readUniques(await invoke<Overview>("unique_overview", { league, category }), page)),
    );
    const items = lists.flat();
    if (!items.length) throw new Error("poe.ninja has no prices for this league");
    uniques.snapshot = { league, fetchedAt: Date.now(), items };
    uniques.error = "";
    localStorage.setItem(STORAGE_KEY, JSON.stringify(uniques.snapshot));
    debugLog(`uniques: ${items.length} prices of ${league} fetched`);
  } catch (e) {
    // The last prices stay, with their own age.
    uniques.error = e instanceof Error ? e.message : String(e);
    debugLog(`uniques: failed: ${e}`);
  } finally {
    uniques.loading = false;
  }
}
